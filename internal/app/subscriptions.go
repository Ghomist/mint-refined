package app

import (
	"context"
	"time"

	"mint-refined/internal/modio"
)

type SubscribedMod struct {
	SearchHit
	// InProfile: the mod (any version) is already in the given profile.
	InProfile bool `json:"inProfile"`
}

// GetSubscriptions lists the user's mod.io subscriptions for DRG and marks the
// ones already in `profile`. Read-only: nothing is changed on mod.io.
func (a *App) GetSubscriptions(profile string) ([]SubscribedMod, error) {
	ctx, cancel := context.WithTimeout(a.ctx, time.Minute)
	defer cancel()
	list, err := a.mods.Client().Subscriptions(ctx)
	if err != nil {
		return nil, err
	}
	a.mods.Remember(list)
	have := a.profileModIDs(ctx, profile)
	out := make([]SubscribedMod, 0, len(list))
	for _, m := range list {
		out = append(out, SubscribedMod{
			SearchHit: hitOf(&m),
			InProfile: have[m.NameID] || have[itoa(m.ID)],
		})
	}
	return out, nil
}

// profileModIDs returns the mod.io slugs and ids (as strings) in a profile.
func (a *App) profileModIDs(ctx context.Context, profile string) map[string]bool {
	have := map[string]bool{}
	for _, p := range a.profiles.Get().Profiles {
		if p.Name != profile {
			continue
		}
		for _, e := range p.Mods {
			if u, err := modio.ParseModURL(e.URL); err == nil {
				have[u.NameID] = true
				if u.ModID != 0 {
					have[itoa(u.ModID)] = true
				}
			}
		}
	}
	return have
}
