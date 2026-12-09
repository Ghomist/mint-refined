//go:build !windows

package steam

func steamRunning() bool { return false }
func activeUser() string { return "" }
