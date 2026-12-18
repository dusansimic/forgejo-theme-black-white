package main

import (
	"fmt"
	"os"
	"strings"
)

// Version is the program version.
const Version = "0.1.0"

// Greet returns a greeting for a name.
func Greet(name string) string {
	if name == "" {
		name = "world"
	}
	return fmt.Sprintf("Hello, %s!", name)
}

// Normalize trims a string and makes it lower case.
func Normalize(s string) string {
	s = strings.TrimSpace(s)
	s = strings.ToLower(s)
	return s
}

// Split cuts a list into words.
func Split(s string) []string {
	return strings.Fields(s)
}

// Join builds a list from words.
func Join(words []string) string {
	return strings.Join(words, " ")
}

func legacy() {
	fmt.Println("old behavior")
}

func main() {
	name := ""
	if len(os.Args) > 1 {
		name = os.Args[1]
	}
	fmt.Println(Greet(name))
	legacy()
}
