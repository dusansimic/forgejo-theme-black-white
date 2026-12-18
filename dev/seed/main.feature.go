package main

import (
	"fmt"
	"os"
	"strings"
)

// Version is the program version.
const Version = "0.2.0"

// Greet returns a greeting for a name and a punctuation mark.
func Greet(name string, excited bool) string {
	if name == "" {
		name = "everyone"
	}
	if excited {
		return fmt.Sprintf("Hello, %s!!!", name)
	}
	return fmt.Sprintf("Hello, %s.", name)
}

// Colors lists the accent colors.
func Colors() []string {
	return []string{"red", "orange", "yellow", "green", "blue", "violet"}
}

func main() {
	name := ""
	if len(os.Args) > 1 {
		name = os.Args[1]
	}
	fmt.Println(Greet(name, true))
	fmt.Println(Join(Colors()))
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
