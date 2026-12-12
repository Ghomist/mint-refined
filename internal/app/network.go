package app

import (
	"context"

	"mint-refined/internal/netcheck"
)

// NetworkCheck probes mod.io and GitHub reachability from this machine.
func (a *App) NetworkCheck() []netcheck.Result {
	ctx := a.ctx
	if ctx == nil {
		ctx = context.Background()
	}
	res := netcheck.Run(ctx, "mint-refined/"+a.version)
	for _, r := range res {
		if !r.OK {
			a.log.Info("network check failed", "host", r.Host, "stage", r.Stage, "err", r.Error)
		}
	}
	return res
}
