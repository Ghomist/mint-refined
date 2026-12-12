import { useState } from "react";
import { BookOpen, Download, Info, RefreshCw, Scale } from "lucide-react";
import ScrollPage from "@/components/app/ScrollPage";
import FormSection from "@/components/app/FormSection";
import SchemaForm, { field } from "@/components/app/SchemaForm";
import { Button } from "@/components/ui/button";
import Logo from "@/components/mint/Logo";
import { useT } from "@/i18n";
import { useApp } from "@/stores/app";
import { backend, errorText } from "@/backend";
import { listen } from "@/platform/events";
import { openUrl } from "@/platform/shell";
import { message } from "@/lib/rockoon-ui/feedback";

const REPO = "https://github.com/Ghomist/mint-refined";
const UPSTREAM = "https://github.com/trumank/mint";

export default function AboutPage() {
  const t = useT();
  const version = useApp(s => s.version);
  const settings = useApp(s => s.settings);
  const release = useApp(s => s.appUpdate);
  const [checking, setChecking] = useState(false);

  const checkUpdate = async () => {
    setChecking(true);
    try {
      const r = await backend.checkAppUpdate();
      useApp.setState({ appUpdate: r });
      if (!r.newer) message.success(t("update.latest"));
    } catch (e) {
      message.error(t("update.checkFailed"), { description: errorText(e) });
    } finally {
      setChecking(false);
    }
  };

  const applyUpdate = async () => {
    const toast = message.loading(t("update.downloading", { p: 0 }));
    const off = listen<{ bytes: number; size: number }>("update:progress", p =>
      toast.update(t("update.downloading", { p: p.size ? Math.round((p.bytes / p.size) * 100) : 0 }))
    );
    try {
      await backend.applyAppUpdate();
    } catch (e) {
      toast.destroy();
      message.error(t("update.failed"), { description: errorText(e) });
    } finally {
      off();
    }
  };

  return (
    <ScrollPage icon={Info} title={t("nav.about")} subtitle={`mint-refined v${version}`}>
      <section className="flex items-center gap-4 rounded-xl border bg-card/92 p-5 shadow-xs">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10">
          <Logo className="size-8 text-primary" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-semibold tracking-tight">mint-refined</span>
            <span className="selectable font-mono text-sm text-muted-foreground">v{version}</span>
          </div>
          <p className="text-sm text-muted-foreground">{t("about.tagline")}</p>
        </div>
        <Button variant="outline" onClick={() => void openUrl(REPO)}>
          GitHub
        </Button>
      </section>

      <FormSection
        icon={RefreshCw}
        title={t("settings.update")}
        badge={release?.newer ? t("guide.new") : undefined}
        description={t("about.updateDesc")}
      >
        <SchemaForm
          items={[
            {
              type: "custom",
              label: t("settings.currentVersion"),
              render: () => (
                <div className="flex items-center gap-2">
                  <span className="flex-1 font-mono text-sm">
                    v{version}
                    {release?.newer && <span className="ml-2 text-primary">→ v{release.version}</span>}
                  </span>
                  {release?.newer && (
                    <Button size="sm" variant="ghost" onClick={() => void openUrl(release.url)}>
                      {t("about.releaseNotes")}
                    </Button>
                  )}
                  {release?.newer ? (
                    <Button size="sm" onClick={() => void applyUpdate()}>
                      <Download />
                      {t("update.install")}
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => void checkUpdate()} disabled={checking}>
                      {t("update.check")}
                    </Button>
                  )}
                </div>
              )
            },
            {
              type: "switch",
              label: t("settings.checkAppUpdates"),
              field: field(!!settings?.checkAppUpdates, v =>
                void backend.updateSettings({ checkAppUpdates: v }).then(s => useApp.setState({ settings: s }))
              )
            }
          ]}
        />
      </FormSection>

      <FormSection icon={Scale} title={t("about.project")} description={t("about.projectDesc")}>
        <SchemaForm
          items={[
            {
              type: "button",
              label: t("about.repo"),
              tip: t("about.repoTip"),
              text: "Ghomist/mint-refined",
              onClick: () => void openUrl(REPO)
            },
            {
              type: "button",
              label: t("about.issues"),
              tip: t("about.issuesTip"),
              text: "GitHub Issues",
              onClick: () => void openUrl(`${REPO}/issues`)
            },
            {
              type: "button",
              label: t("settings.upstream"),
              tip: t("about.upstreamTip"),
              text: "trumank/mint",
              onClick: () => void openUrl(UPSTREAM)
            },
            {
              type: "button",
              label: t("about.license"),
              tip: t("about.licenseTip"),
              text: "MIT",
              onClick: () => void openUrl(`${REPO}/blob/master/LICENSE`)
            }
          ]}
        />
        <div className="mt-4 flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-xs leading-relaxed text-muted-foreground">
          <BookOpen className="mt-0.5 size-3.5 shrink-0" />
          <span>{t("about.disclaimer")}</span>
        </div>
      </FormSection>
    </ScrollPage>
  );
}
