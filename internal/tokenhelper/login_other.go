//go:build !windows

package tokenhelper

import "errors"

func runLoginWindow(dataDir, lang string, onToken func(string)) error {
	return errors.New("the embedded login window is only available on Windows")
}
