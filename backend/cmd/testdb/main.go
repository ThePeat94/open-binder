// Command testdb creates and drops the databases of the browser tests on the server behind E2E_DATABASE_URL.
//
//	testdb create             prints the address of an empty database
//	testdb create <address>   prints the address of a copy of that database, which nobody may be using
//	testdb run <address> <sql>
//	testdb drop <address>…
package main

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"net/url"
	"os"
	"strings"

	"github.com/jackc/pgx/v5"
)

var errUsage = errors.New("usage: E2E_DATABASE_URL=postgres://… testdb create|run|drop [argument…]")

func main() {
	if err := run(context.Background(), os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run(ctx context.Context, args []string) error {
	server, err := url.Parse(os.Getenv("E2E_DATABASE_URL"))
	if err != nil {
		return err
	}
	if server.Host == "" || len(args) == 0 {
		return errUsage
	}
	db, err := pgx.Connect(ctx, server.String())
	if err != nil {
		return err
	}
	defer db.Close(ctx)

	switch command, args := args[0], args[1:]; {
	case command == "create" && len(args) < 2:
		return create(ctx, db, server, args)
	case command == "run" && len(args) == 2:
		return runIn(ctx, args[0], args[1])
	case command == "drop":
		return drop(ctx, db, args)
	default:
		return errUsage
	}
}

func create(ctx context.Context, db *pgx.Conn, server *url.URL, template []string) error {
	name := "e2e_" + strings.ToLower(rand.Text())
	query := "CREATE DATABASE " + name
	if len(template) > 0 {
		from, err := databaseIn(template[0])
		if err != nil {
			return err
		}
		query += " TEMPLATE " + from
	}
	if _, err := db.Exec(ctx, query); err != nil {
		return err
	}
	address := *server
	address.Path = "/" + name
	fmt.Println(address.String())
	return nil
}

func runIn(ctx context.Context, address, sql string) error {
	db, err := pgx.Connect(ctx, address)
	if err != nil {
		return err
	}
	defer db.Close(ctx)
	_, err = db.Exec(ctx, sql)
	return err
}

func drop(ctx context.Context, db *pgx.Conn, addresses []string) error {
	for _, address := range addresses {
		name, err := databaseIn(address)
		if err != nil {
			return err
		}
		if _, err := db.Exec(ctx, "DROP DATABASE IF EXISTS "+name+" WITH (FORCE)"); err != nil {
			return err
		}
	}
	return nil
}

// databaseIn accepts only names that create has made, so that nothing else can be dropped.
func databaseIn(address string) (string, error) {
	parsed, err := url.Parse(address)
	if err != nil {
		return "", err
	}
	name := strings.TrimPrefix(parsed.Path, "/")
	if !strings.HasPrefix(name, "e2e_") {
		return "", fmt.Errorf("%q is no database of the browser tests", name)
	}
	return pgx.Identifier{name}.Sanitize(), nil
}
