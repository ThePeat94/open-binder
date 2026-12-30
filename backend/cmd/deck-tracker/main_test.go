package main

import (
	"bufio"
	"crypto/tls"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/ThePeat94/open-binder/internal/phone"
	"github.com/ThePeat94/open-binder/internal/store/storetest"
)

// TestMain runs the program itself instead of the tests when a test has started it.
func TestMain(m *testing.M) {
	if os.Getenv("RUN_DECK_TRACKER") != "" {
		main()
		return
	}
	os.Exit(m.Run())
}

type program struct {
	*exec.Cmd
	dataDir string
	output  *bufio.Scanner
}

func prepare(t *testing.T, args ...string) *program {
	t.Helper()
	app := &program{Cmd: exec.Command(os.Args[0], args...), dataDir: t.TempDir()}
	app.Env = append(os.Environ(), "RUN_DECK_TRACKER=1", "DATABASE_URL="+storetest.NewURL(t), "PORT=0", "PHONE_PORT=0",
		"LISTEN_ADDRESS=0.0.0.0", "DATA_DIR="+app.dataDir)
	app.Stderr = os.Stderr
	return app
}

func start(t *testing.T, args ...string) *program {
	t.Helper()
	return prepare(t, args...).run(t)
}

func (p *program) run(t *testing.T) *program {
	t.Helper()
	output, err := p.StdoutPipe()
	if err != nil {
		t.Fatal(err)
	}
	p.output = bufio.NewScanner(output)
	if err := p.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = p.Process.Kill() })
	return p
}

// waitFor answers what the program writes after "<name>=".
func (p *program) waitFor(t *testing.T, name string) string {
	t.Helper()
	pattern := regexp.MustCompile(`\b` + name + `=(\S+)`)
	for p.output.Scan() {
		if found := pattern.FindStringSubmatch(p.output.Text()); found != nil {
			return found[1]
		}
	}
	t.Fatalf("the program ended without %s", name)
	return ""
}

func TestIsOnlyReachableFromTheNetworkWhenItAsksForTheKey(t *testing.T) {
	addresses, err := phone.LocalAddresses()
	if err != nil {
		t.Fatal(err)
	}
	if len(addresses) == 0 {
		t.Skip("this computer has no network")
	}
	portOf := func(address string) string { return address[strings.LastIndex(address, ":"):] }

	open := start(t, "serve").waitFor(t, "address")
	if got, err := statusAt(open + "/api/unknown"); err != nil || got != http.StatusNotFound {
		t.Errorf("got %d, %v on this computer", got, err)
	}
	if got, err := statusAt("http://" + addresses[0] + portOf(open)); err == nil {
		t.Errorf("got %d from the network without a key", got)
	}
	hosted := start(t, "serve", "--hosted").waitFor(t, "address")
	fromNetwork := "http://" + addresses[0] + portOf(hosted) + "/api/unknown"
	if got, err := statusAt(fromNetwork); err != nil || got != http.StatusUnauthorized {
		t.Errorf("got %d, %v from the network with a key", got, err)
	}
}

func TestLoadsPricesWhenThePersonAsksForThem(t *testing.T) {
	upstream := httptest.NewServer(http.NotFoundHandler())
	defer upstream.Close()
	app := prepare(t, "serve")
	app.Env = append(app.Env, "UPSTREAM_URL="+upstream.URL)
	address := app.run(t).waitFor(t, "address")
	response, err := http.Post(address+"/api/prices/backfill", "application/json", nil)
	if err != nil {
		t.Fatal(err)
	}
	response.Body.Close()
	if response.StatusCode != http.StatusOK && response.StatusCode != http.StatusAccepted {
		t.Errorf("got %d", response.StatusCode)
	}
}

func TestShowsMetricsOnlyAtTheirOwnAddress(t *testing.T) {
	app := prepare(t, "serve")
	app.Env = append(app.Env, "METRICS_ADDRESS=127.0.0.1:0")
	app.run(t)
	// Both servers start at the same time, so either line can be the first.
	addresses := map[string]string{}
	for len(addresses) < 2 && app.output.Scan() {
		for _, name := range []string{"address", "metricsAddress"} {
			if _, address, found := strings.Cut(app.output.Text(), " "+name+"="); found {
				addresses[name] = address
			}
		}
	}
	if got, err := statusAt(addresses["address"] + "/api/version"); err != nil || got != http.StatusOK {
		t.Errorf("got %d, %v from the app", got, err)
	}
	for _, path := range []string{"/metrics", "/api/metrics"} {
		if got, err := statusAt(addresses["address"] + path); err != nil || got != http.StatusNotFound {
			t.Errorf("got %d, %v for %s of the app", got, err, path)
		}
	}
	response, err := http.Get(addresses["metricsAddress"] + "/metrics")
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	numbers, err := io.ReadAll(response.Body)
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{
		`http_request_duration_seconds_count{route="GET /api/version",status="200"} 1`, "db_connections_max ", "go_goroutines ",
	} {
		if !strings.Contains(string(numbers), want) {
			t.Errorf("%s is missing in\n%s", want, numbers)
		}
	}
}

func statusAt(address string, cookies ...*http.Cookie) (int, error) {
	request, err := http.NewRequest(http.MethodGet, address, nil)
	if err != nil {
		return 0, err
	}
	for _, cookie := range cookies {
		request.AddCookie(cookie)
	}
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		return 0, err
	}
	return response.StatusCode, response.Body.Close()
}

func TestPhonesConnectWithTheirOwnKey(t *testing.T) {
	app := start(t, "serve", "--phone")
	address := app.waitFor(t, "phoneAddress")
	key, err := os.ReadFile(filepath.Join(app.dataDir, "phone", "access-key.txt"))
	if err != nil {
		t.Fatal(err)
	}
	certificate := address + "/api/open-binder.crt"
	if got, err := statusAt(certificate); err != nil || got != http.StatusUnauthorized {
		t.Errorf("got %d, %v without the key", got, err)
	}
	body := strings.NewReader(`{"key":"` + strings.TrimSpace(string(key)) + `"}`)
	answer, err := http.Post(address+"/api/connection", "application/json", body)
	if err != nil {
		t.Fatal(err)
	}
	answer.Body.Close()
	if got, err := statusAt(certificate, answer.Cookies()...); err != nil || got != http.StatusOK {
		t.Errorf("got %d, %v with the key", got, err)
	}
}

func TestPhoneCreatesTheCertificateForTheInterface(t *testing.T) {
	app := prepare(t, "phone")
	output, err := app.Output()
	if err != nil {
		t.Fatal(err)
	}
	key, err := os.ReadFile(filepath.Join(app.dataDir, "phone", "access-key.txt"))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(output), "Key: "+string(key)) {
		t.Errorf("the key is missing in\n%s", output)
	}
	content, err := os.ReadFile(filepath.Join(app.dataDir, "phone", "certificate.json"))
	if err != nil {
		t.Fatal(err)
	}
	var certificate struct{ Key, Cert string }
	if err := json.Unmarshal(content, &certificate); err != nil {
		t.Fatal(err)
	}
	if _, err := tls.X509KeyPair([]byte(certificate.Cert), []byte(certificate.Key)); err != nil {
		t.Error(err)
	}
}

func TestEndsWhenItIsToldTo(t *testing.T) {
	app := start(t, "serve", "--hosted")
	address := strings.TrimPrefix(app.waitFor(t, "address"), "http://")
	unused, err := net.Dial("tcp", address)
	if err != nil {
		t.Fatal(err)
	}
	defer unused.Close()

	begin := time.Now()
	if err := app.Process.Signal(syscall.SIGTERM); err != nil {
		t.Fatal(err)
	}
	if err := app.Wait(); err != nil {
		t.Error(err)
	}
	if took := time.Since(begin); took > 3*time.Second {
		t.Errorf("took %s", took)
	}
}

func TestLinkConnectsADeviceWithTheServer(t *testing.T) {
	app := prepare(t, "link", "cards.example.com")
	if err := os.WriteFile(filepath.Join(app.dataDir, "access-key.txt"), []byte("ABCDEFGH2345\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	output, err := app.Output()
	if err != nil {
		t.Fatal(err)
	}
	const address = "https://cards.example.com/#key=ABCDEFGH2345"
	code, err := qrCode(address)
	if err != nil {
		t.Fatal(err)
	}
	if want := code + "\n" + address + "\n"; !strings.HasPrefix(string(output), want) {
		t.Errorf("got\n%s\nwant\n%s", output, want)
	}
}

func TestLinkTakesAnAddressWithoutCertificate(t *testing.T) {
	app := prepare(t, "link", "http://localhost:4600")
	if err := os.WriteFile(filepath.Join(app.dataDir, "access-key.txt"), []byte("HOME\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	output, err := app.Output()
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(output), "\nhttp://localhost:4600/#key=HOME\n") {
		t.Errorf("got\n%s", output)
	}
}

func TestPhoneGuide(t *testing.T) {
	code, err := qrCode("https://192.168.1.5:4643/#key=ABCDEFGH2345")
	if err != nil {
		t.Fatal(err)
	}
	for _, test := range []struct {
		names []string
		want  []string
	}{
		{nil, []string{"No network connection found."}},
		{
			[]string{"192.168.1.5", "10.8.0.2", "laptop.local"},
			[]string{
				code,
				"Or open: https://192.168.1.5:4643\nKey: ABCDEFGH2345\n",
				"If that does not work, try: https://10.8.0.2:4643, https://laptop.local:4643",
			},
		},
	} {
		guide, err := phoneGuide(test.names, "ABCDEFGH2345")
		if err != nil {
			t.Fatal(err)
		}
		for _, want := range test.want {
			if !strings.Contains(guide, want) {
				t.Errorf("%q is missing in\n%s", want, guide)
			}
		}
	}
}
