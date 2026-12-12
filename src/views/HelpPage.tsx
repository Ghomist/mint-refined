import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Cpu, ExternalLink, HelpCircle, Info, Layers, LifeBuoy, PackagePlus, Rocket, Wifi } from "lucide-react";
import ScrollPage from "@/components/app/ScrollPage";
import FormSection from "@/components/app/FormSection";
import SectionNav from "@/components/app/SectionNav";
import { Button } from "@/components/ui/button";
import Prose from "@/components/mint/Prose";
import { useScrollSpy, scrollToSection } from "@/lib/rockoon-ui/scroll-spy";
import { useT } from "@/i18n";
import { markSeen } from "@/stores/pref";
import { openUrl } from "@/platform/shell";

const FAQ = ["notWorking", "gameUpdate", "multiplayer", "token", "slow", "remove"] as const;

export default function HelpPage() {
  const t = useT();
  const navigate = useNavigate();
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => markSeen("help"), []);

  const sections = [
    { id: "start", label: t("help.start.title"), icon: Rocket },
    { id: "install", label: t("help.install.title"), icon: PackagePlus },
    { id: "profiles", label: t("help.profiles.title"), icon: Layers },
    { id: "how", label: t("help.how.title"), icon: Cpu },
    { id: "faq", label: t("help.faq.title"), icon: HelpCircle }
  ];
  const active = useScrollSpy(sections.map(s => s.id), scrollRef);

  return (
    <ScrollPage
      icon={LifeBuoy}
      title={t("help.title")}
      subtitle={t("help.subtitle")}
      scrollRef={scrollRef}
      nav={<SectionNav items={sections} activeId={active} onSelect={scrollToSection} />}
    >
      <FormSection id="start" icon={Rocket} title={t("help.start.title")} description={t("help.start.desc")}>
        <Prose text={t("help.start.body")} />
      </FormSection>

      <FormSection id="install" icon={PackagePlus} title={t("help.install.title")} description={t("help.install.desc")}>
        <Prose text={t("help.install.body")} />
      </FormSection>

      <FormSection id="profiles" icon={Layers} title={t("help.profiles.title")} description={t("help.profiles.desc")}>
        <Prose text={t("help.profiles.body")} />
      </FormSection>

      <FormSection id="how" icon={Cpu} title={t("help.how.title")} description={t("help.how.desc")}>
        <Prose text={t("help.how.body")} />
      </FormSection>

      <FormSection id="faq" icon={HelpCircle} title={t("help.faq.title")}>
        <div className="flex flex-col divide-y divide-border/60">
          {FAQ.map(k => (
            <div key={k} className="py-3 first:pt-0 last:pb-0">
              <div className="mb-1 text-sm font-semibold">{t(`help.faq.${k}.q`)}</div>
              <Prose text={t(`help.faq.${k}.a`)} className="text-muted-foreground" />
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4">
          <span className="mr-auto text-sm text-muted-foreground">{t("help.more")}</span>
          <Button size="sm" variant="outline" onClick={() => navigate("/network")}>
            <Wifi />
            {t("nav.network")}
          </Button>
          <Button size="sm" variant="outline" onClick={() => void openUrl("https://github.com/Ghomist/mint-refined/issues")}>
            <ExternalLink />
            {t("about.issues")}
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate("/about")}>
            <Info />
            {t("nav.about")}
          </Button>
        </div>
      </FormSection>
      <div className="h-[30vh]" />
    </ScrollPage>
  );
}
