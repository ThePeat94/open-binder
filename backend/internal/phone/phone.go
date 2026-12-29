// Package phone opens the app for phones in the network at home, with a certificate that they can trust.
package phone

import (
	"crypto/tls"
	"encoding/json"
	"errors"
	"io/fs"
	"net"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"

	"github.com/ThePeat94/mtg-deck-tracker/internal/access"
)

const renewBefore = 30 * day

type Setup struct {
	AccessKey   string
	Certificate tls.Certificate
	// Authority is the certificate in DER format that a phone has to trust before it installs the app.
	Authority []byte
}

// Load reads the key and the certificates from the folder and creates what is missing or no longer fits.
func Load(dir string, addresses []string) (Setup, error) {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return Setup{}, err
	}
	authority, err := loadAuthority(filepath.Join(dir, "authority.json"))
	if err != nil {
		return Setup{}, err
	}
	names := append([]string{"localhost"}, LocalNames()...)
	for _, address := range addresses {
		if isHomeAddress(address) {
			names = append(names, address)
		}
	}
	saved, err := loadCertificate(filepath.Join(dir, "certificate.json"), authority, names)
	if err != nil {
		return Setup{}, err
	}
	served, err := saved.parse()
	if err != nil {
		return Setup{}, err
	}
	trusted, err := authority.parse()
	if err != nil {
		return Setup{}, err
	}
	key, err := access.LoadKey(filepath.Join(dir, "access-key.txt"))
	return Setup{AccessKey: key, Certificate: served, Authority: trusted.Certificate[0]}, err
}

// loadAuthority keeps the authority as long as possible, because every phone has to trust a new one by hand.
func loadAuthority(file string) (certificate, error) {
	saved, err := readCertificate(file)
	if err != nil || saved.isFresh() {
		return saved, err
	}
	authority, err := createAuthority()
	if err != nil {
		return certificate{}, err
	}
	return authority, writeCertificate(file, authority)
}

func loadCertificate(file string, authority certificate, names []string) (certificate, error) {
	saved, err := readCertificate(file)
	if err != nil {
		return certificate{}, err
	}
	isMissing := func(name string) bool { return !slices.Contains(saved.Names, name) }
	if saved.isFresh() && strings.HasSuffix(saved.Cert, authority.Cert) && !slices.ContainsFunc(names, isMissing) {
		return saved, nil
	}
	created, err := createServerCertificate(authority, names)
	if err != nil {
		return certificate{}, err
	}
	return created, writeCertificate(file, created)
}

// readCertificate answers an expired certificate when there is no file.
func readCertificate(file string) (certificate, error) {
	content, err := os.ReadFile(file)
	if errors.Is(err, fs.ErrNotExist) {
		return certificate{}, nil
	}
	if err != nil {
		return certificate{}, err
	}
	var saved certificate
	err = json.Unmarshal(content, &saved)
	return saved, err
}

func writeCertificate(file string, content certificate) error {
	encoded, err := json.Marshal(content)
	if err != nil {
		return err
	}
	if err := os.WriteFile(file, encoded, 0o600); err != nil {
		return err
	}
	return os.Chmod(file, 0o600)
}

var announcedName = regexp.MustCompile(`(?i)^[a-z\d-]+\.local$`)

// LocalNames answers the name of this computer when it announces it in the network, as Macs do. The name stays when the
// address changes.
func LocalNames() []string {
	name, err := os.Hostname()
	if err != nil {
		return nil
	}
	return announcedNames(name)
}

func announcedNames(hostname string) []string {
	if !announcedName.MatchString(hostname) {
		return nil
	}
	return []string{strings.ToLower(hostname)}
}

type adapter struct {
	name      string
	addresses []net.Addr
}

// LocalAddresses answers the addresses of this computer in its networks: first Wi-Fi and Ethernet, then VPN and virtual
// adapters.
func LocalAddresses() ([]string, error) {
	interfaces, err := net.Interfaces()
	if err != nil {
		return nil, err
	}
	var adapters []adapter
	for _, found := range interfaces {
		if found.Flags&net.FlagLoopback != 0 || found.Flags&net.FlagRunning == 0 {
			continue
		}
		addresses, err := found.Addrs()
		if err != nil {
			return nil, err
		}
		adapters = append(adapters, adapter{found.Name, addresses})
	}
	return sortAddresses(adapters), nil
}

var realAdapter = regexp.MustCompile(`^(en|eth|wl)`)

func sortAddresses(adapters []adapter) []string {
	var first, last []string
	for _, adapter := range adapters {
		for _, address := range adapter.addresses {
			network, ok := address.(*net.IPNet)
			if !ok || network.IP.To4() == nil {
				continue
			}
			if realAdapter.MatchString(adapter.name) {
				first = append(first, network.IP.String())
			} else {
				last = append(last, network.IP.String())
			}
		}
	}
	return append(first, last...)
}
