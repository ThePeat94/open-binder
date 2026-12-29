package phone

import (
	"bytes"
	"crypto/x509"
	"encoding/json"
	"net"
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"
)

func load(t *testing.T, dir string, addresses ...string) Setup {
	t.Helper()
	setup, err := Load(dir, addresses)
	if err != nil {
		t.Fatal(err)
	}
	return setup
}

// served is the certificate that the interface shows to phones.
func served(t *testing.T, dir string) *x509.Certificate {
	t.Helper()
	saved, err := readCertificate(filepath.Join(dir, "certificate.json"))
	if err != nil {
		t.Fatal(err)
	}
	return parsed(t, saved)
}

func TestLoadKeepsEverythingUntilTheAddressChanges(t *testing.T) {
	dir := t.TempDir()
	first := load(t, dir, "192.168.1.5")
	certificate := served(t, dir)
	again := load(t, dir, "192.168.1.5")
	if again.AccessKey != first.AccessKey || !served(t, dir).Equal(certificate) {
		t.Error("the second start changed something")
	}
	moved := load(t, dir, "10.0.0.7", "93.184.216.34")
	if moved.AccessKey != first.AccessKey || !bytes.Equal(moved.Authority, first.Authority) {
		t.Error("phones have to connect again after the address has changed")
	}
	if err := served(t, dir).VerifyHostname("10.0.0.7"); err != nil {
		t.Error(err)
	}
	if served(t, dir).VerifyHostname("93.184.216.34") == nil {
		t.Error("the certificate covers an address outside the network at home")
	}
	for _, name := range []string{"access-key.txt", "authority.json", "certificate.json"} {
		info, err := os.Stat(filepath.Join(dir, name))
		if err != nil {
			t.Fatal(err)
		}
		if info.Mode().Perm() != 0o600 {
			t.Errorf("%s has the mode %o", name, info.Mode().Perm())
		}
	}
}

func TestLoadReplacesTheSelfSignedCertificateOfEarlierVersions(t *testing.T) {
	dir := t.TempDir()
	old, err := json.Marshal(map[string]any{
		"addresses": []string{"192.168.1.5"}, "expires": time.Now().Add(100 * day).UnixMilli(), "key": "old", "cert": "old",
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "certificate.json"), old, 0o600); err != nil {
		t.Fatal(err)
	}
	setup := load(t, dir, "192.168.1.5")
	authority, err := x509.ParseCertificate(setup.Authority)
	if err != nil {
		t.Fatal(err)
	}
	if err := served(t, dir).CheckSignatureFrom(authority); err != nil {
		t.Error(err)
	}
}

func TestAnnouncedNames(t *testing.T) {
	if got := announcedNames("Laptop.local"); !slices.Equal(got, []string{"laptop.local"}) {
		t.Errorf("got %v", got)
	}
	if got := announcedNames("laptop.example.com"); len(got) != 0 {
		t.Errorf("got %v", got)
	}
}

func TestWiFiComesBeforeVPN(t *testing.T) {
	address := func(text string) []net.Addr { return []net.Addr{&net.IPNet{IP: net.ParseIP(text)}} }
	got := sortAddresses([]adapter{
		{"utun3", address("10.8.0.2")}, {"en0", append(address("fe80::1"), address("192.168.1.5")...)},
	})
	if !slices.Equal(got, []string{"192.168.1.5", "10.8.0.2"}) {
		t.Errorf("got %v", got)
	}
}
