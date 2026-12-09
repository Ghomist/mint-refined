package main

import (
	"embed"
	"os"
	"path/filepath"
	"runtime"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/windows"

	"mint-refined/internal/app"
	"mint-refined/internal/tokenhelper"
	"mint-refined/internal/update"
)

//go:embed all:dist
var assets embed.FS

// version is set at build time: -ldflags "-X main.version=1.2.3"
var version = "0.3.0-dev"

func webviewDataDir() string {
	base, err := os.UserCacheDir()
	if err != nil {
		return ""
	}
	dir := filepath.Join(base, "mint-refined", "webview")
	_ = os.MkdirAll(dir, 0o755)
	return dir
}

func main() {
	// Helper mode: the embedded mod.io login window runs as a child process.
	if tokenhelper.MaybeRunLogin(os.Args[1:]) {
		return
	}
	update.CleanupOld()

	a := app.New(version)
	err := wails.Run(&options.App{
		Title:            "mint-refined",
		Width:            1180,
		Height:           760,
		MinWidth:         960,
		MinHeight:        600,
		Frameless:        runtime.GOOS == "windows",
		BackgroundColour: &options.RGBA{R: 18, G: 18, B: 20, A: 255},
		AssetServer:      &assetserver.Options{Assets: assets},
		DragAndDrop:      &options.DragAndDrop{EnableFileDrop: true},
		SingleInstanceLock: &options.SingleInstanceLock{
			UniqueId: "com.ghomist.mint-refined",
		},
		// Wails' own --disable-features flag overrides WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS;
		// skip it when that variable is set (used for remote debugging / screenshots).
		
		OnStartup:                        a.Startup,
		Bind:                             []interface{}{a},
		Windows: &windows.Options{
			WebviewUserDataPath: webviewDataDir(),
		},
	})
	if err != nil {
		println("Error:", err.Error())
	}
}
