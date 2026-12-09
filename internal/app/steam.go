package app

import (
	"context"
	"errors"
	"time"

	wruntime "github.com/wailsapp/wails/v2/pkg/runtime"

	"mint-refined/internal/drg"
	"mint-refined/internal/steam"
)

func (a *App) steamRoot() string {
	if inst := a.installation(); inst != nil && inst.Kind != drg.Steam {
		return "" // Xbox / Microsoft Store builds have no Steam launch options
	}
	return drg.SteamRoot()
}

// GetLaunchOptionStatus reports whether DRG is launched with -disablemodding.
func (a *App) GetLaunchOptionStatus() steam.Status {
	return steam.GetStatus(a.steamRoot())
}

// ApplyLaunchOption adds -disablemodding to DRG's Steam launch options. If Steam
// is running it is closed gracefully first and restarted afterwards.
func (a *App) ApplyLaunchOption() (steam.Status, error) {
	root := a.steamRoot()
	if root == "" {
		return steam.Status{}, errors.New("steam not found")
	}
	opCtx, done, err := a.beginOp("steam")
	if err != nil {
		return steam.GetStatus(root), err
	}
	defer done()
	ctx, cancel := context.WithTimeout(opCtx, 90*time.Second)
	defer cancel()
	return steam.Apply(ctx, root)
}

// LaunchGame starts DRG through Steam. When the launch option isn't saved,
// the flag is passed for this launch only (Steam asks the user to confirm).
func (a *App) LaunchGame() error {
	inst := a.installation()
	if inst != nil && inst.Kind == drg.Xbox {
		return errors.New("xbox: launch the game from the Xbox app")
	}
	url := "steam://rungameid/" + steam.AppID
	if st := steam.GetStatus(drg.SteamRoot()); st.Supported && !st.Configured {
		url = "steam://run/" + steam.AppID + "//" + steam.Flag + "/"
	}
	wruntime.BrowserOpenURL(a.ctx, url)
	return nil
}
