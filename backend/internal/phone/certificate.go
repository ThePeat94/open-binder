package phone

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/pem"
	"fmt"
	"net"
	"net/netip"
	"slices"
	"time"
)

const (
	day           = 24 * time.Hour
	authorityDays = 3650
	// Phones refuse certificates that are valid for much longer.
	serverDays = 365
)

var (
	homeDomains  = []string{"local", "localhost"}
	homeNetworks = []netip.Prefix{
		netip.MustParsePrefix("10.0.0.0/8"),
		netip.MustParsePrefix("100.64.0.0/10"),
		netip.MustParsePrefix("127.0.0.0/8"),
		netip.MustParsePrefix("172.16.0.0/12"),
		netip.MustParsePrefix("192.168.0.0/16"),
	}
)

// certificate is how a file holds it. Phones trust the authority in such a file, so the format has to stay.
type certificate struct {
	Key  string `json:"key"`
	Cert string `json:"cert"`
	// Expires is in milliseconds since 1970.
	Expires int64    `json:"expires"`
	Names   []string `json:"names,omitempty"`
}

// createAuthority makes an authority for all addresses of this server. A phone that trusts it does so only for names and
// addresses inside a home network.
func createAuthority() (certificate, error) {
	number := make([]byte, 2)
	_, _ = rand.Read(number)
	template := &x509.Certificate{
		Subject:               pkix.Name{CommonName: fmt.Sprintf("Deck Tracker %X", number)},
		BasicConstraintsValid: true,
		IsCA:                  true,
		MaxPathLenZero:        true,
		KeyUsage:              x509.KeyUsageCertSign | x509.KeyUsageCRLSign,
		PermittedDNSDomains:   homeDomains,
	}
	for _, network := range homeNetworks {
		template.PermittedIPRanges = append(template.PermittedIPRanges, &net.IPNet{
			IP: network.Addr().AsSlice(), Mask: net.CIDRMask(network.Bits(), network.Addr().BitLen()),
		})
	}
	return issue(template, nil, authorityDays)
}

func createServerCertificate(authority certificate, names []string) (certificate, error) {
	issuer, err := authority.parse()
	if err != nil {
		return certificate{}, err
	}
	template := &x509.Certificate{
		Subject:               pkix.Name{CommonName: "Deck Tracker"},
		BasicConstraintsValid: true,
		KeyUsage:              x509.KeyUsageDigitalSignature,
		ExtKeyUsage:           []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
	}
	for _, name := range names {
		if address := net.ParseIP(name); address != nil {
			template.IPAddresses = append(template.IPAddresses, address)
		} else {
			template.DNSNames = append(template.DNSNames, name)
		}
	}
	issued, err := issue(template, &issuer, serverDays)
	issued.Cert += authority.Cert
	issued.Names = names
	return issued, err
}

// issue signs with the key of the issuer, or with its own key when there is none.
func issue(template *x509.Certificate, issuer *tls.Certificate, days int) (certificate, error) {
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return certificate{}, err
	}
	template.NotBefore = time.Now().Add(-day)
	template.NotAfter = time.Now().Add(time.Duration(days) * day)
	if issuer == nil {
		issuer = &tls.Certificate{Leaf: template, PrivateKey: key}
	}
	signed, err := x509.CreateCertificate(rand.Reader, template, issuer.Leaf, &key.PublicKey, issuer.PrivateKey)
	if err != nil {
		return certificate{}, err
	}
	private, err := x509.MarshalPKCS8PrivateKey(key)
	if err != nil {
		return certificate{}, err
	}
	return certificate{
		Key:     string(pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: private})),
		Cert:    string(pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: signed})),
		Expires: template.NotAfter.UnixMilli(),
	}, nil
}

func (c certificate) parse() (tls.Certificate, error) {
	return tls.X509KeyPair([]byte(c.Cert), []byte(c.Key))
}

func (c certificate) isFresh() bool {
	return time.Until(time.UnixMilli(c.Expires)) > renewBefore
}

// isHomeAddress is false for addresses that the authority must not vouch for.
func isHomeAddress(text string) bool {
	address, err := netip.ParseAddr(text)
	return err == nil && slices.ContainsFunc(homeNetworks, func(network netip.Prefix) bool { return network.Contains(address) })
}
