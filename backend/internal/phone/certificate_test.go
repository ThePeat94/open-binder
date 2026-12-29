package phone

import (
	"crypto/tls"
	"crypto/x509"
	"errors"
	"net"
	"testing"
	"time"
)

func newAuthority(t *testing.T) certificate {
	t.Helper()
	authority, err := createAuthority()
	if err != nil {
		t.Fatal(err)
	}
	return authority
}

func parsed(t *testing.T, content certificate) *x509.Certificate {
	t.Helper()
	pair, err := content.parse()
	if err != nil {
		t.Fatal(err)
	}
	return pair.Leaf
}

// connect answers why a device that trusts the authority refuses the server, or nil.
func connect(t *testing.T, authority *x509.Certificate, server tls.Certificate, name string) error {
	t.Helper()
	listener, err := tls.Listen("tcp", "127.0.0.1:0", &tls.Config{Certificates: []tls.Certificate{server}})
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	go func() {
		if connection, err := listener.Accept(); err == nil {
			_ = connection.(*tls.Conn).Handshake()
			_ = connection.Close()
		}
	}()
	trusted := x509.NewCertPool()
	trusted.AddCert(authority)
	connection, err := tls.Dial("tcp", listener.Addr().String(), &tls.Config{RootCAs: trusted, ServerName: name})
	if err != nil {
		return err
	}
	return connection.Close()
}

func TestAuthorityIsOnlyTrustedAtHome(t *testing.T) {
	for _, test := range []struct {
		names     []string
		visited   string
		isRefused bool
	}{
		{[]string{"localhost", "127.0.0.1", "192.168.178.20"}, "127.0.0.1", false},
		{[]string{"laptop.local", "127.0.0.1"}, "laptop.local", false},
		{[]string{"example.com", "127.0.0.1"}, "example.com", true},
		{[]string{"127.0.0.1", "93.184.216.34"}, "127.0.0.1", true},
	} {
		authority := newAuthority(t)
		created, err := createServerCertificate(authority, test.names)
		if err != nil {
			t.Fatal(err)
		}
		server, err := created.parse()
		if err != nil {
			t.Fatal(err)
		}
		err = connect(t, parsed(t, authority), server, test.visited)
		var invalid x509.CertificateInvalidError
		isRefused := errors.As(err, &invalid) && invalid.Reason == x509.CANotAuthorizedForThisName
		if isRefused != test.isRefused || !test.isRefused && err != nil {
			t.Errorf("%s with a certificate for %v: %v", test.visited, test.names, err)
		}
	}
}

func TestPhonesAcceptTheCertificates(t *testing.T) {
	authority := newAuthority(t)
	created, err := createServerCertificate(authority, []string{"192.168.1.5"})
	if err != nil {
		t.Fatal(err)
	}
	leaf, root := parsed(t, created), parsed(t, authority)
	if err := leaf.CheckSignatureFrom(root); err != nil {
		t.Error(err)
	}
	if !root.IsCA || leaf.IsCA || root.PermittedDNSDomainsCritical {
		t.Error("only the authority may sign, and phones may ignore its limits when they do not know them")
	}
	if len(leaf.ExtKeyUsage) != 1 || leaf.ExtKeyUsage[0] != x509.ExtKeyUsageServerAuth {
		t.Errorf("the certificate is for %v", leaf.ExtKeyUsage)
	}
	if valid := leaf.NotAfter.Sub(leaf.NotBefore); valid >= 398*24*time.Hour {
		t.Errorf("valid for %s", valid)
	}
}

func TestIsHomeAddress(t *testing.T) {
	for address, want := range map[string]bool{
		"192.168.178.20": true, "10.1.2.3": true, "172.16.0.1": true, "172.31.9.9": true, "100.100.1.1": true,
		"8.8.8.8": false, "172.32.0.1": false, "192.169.0.1": false, "100.128.0.1": false,
	} {
		if got := isHomeAddress(address); got != want {
			t.Errorf("isHomeAddress(%s) = %t", address, got)
		}
		if net.ParseIP(address) == nil {
			t.Errorf("%s is not an address", address)
		}
	}
}
