//go:build windows

package steam

import (
	"strconv"
	"strings"
	"unsafe"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

func steamRunning() bool {
	snap, err := windows.CreateToolhelp32Snapshot(windows.TH32CS_SNAPPROCESS, 0)
	if err != nil {
		return false
	}
	defer windows.CloseHandle(snap)
	var pe windows.ProcessEntry32
	pe.Size = uint32(unsafe.Sizeof(pe))
	for err = windows.Process32First(snap, &pe); err == nil; err = windows.Process32Next(snap, &pe) {
		if strings.EqualFold(windows.UTF16ToString(pe.ExeFile[:]), "steam.exe") {
			return true
		}
	}
	return false
}

// activeUser is the 32-bit account id of the logged-in (or last) Steam user.
func activeUser() string {
	for _, k := range []struct{ path, name string }{
		{`Software\Valve\Steam\ActiveProcess`, "ActiveUser"},
	} {
		key, err := registry.OpenKey(registry.CURRENT_USER, k.path, registry.QUERY_VALUE)
		if err != nil {
			continue
		}
		v, _, err := key.GetIntegerValue(k.name)
		key.Close()
		if err == nil && v != 0 {
			return strconv.FormatUint(v, 10)
		}
	}
	return ""
}
