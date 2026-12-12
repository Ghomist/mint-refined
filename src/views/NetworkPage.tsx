import { Wifi } from "lucide-react";
import ScrollPage from "@/components/app/ScrollPage";
import FormSection from "@/components/app/FormSection";
import NetworkCheck from "@/components/mint/NetworkCheck";
import { useT } from "@/i18n";

export default function NetworkPage() {
  const t = useT();
  return (
    <ScrollPage icon={Wifi} title={t("nav.network")} subtitle={t("network.subtitle")}>
      <FormSection icon={Wifi} title={t("network.title")} description={t("network.desc")}>
        <NetworkCheck />
      </FormSection>
    </ScrollPage>
  );
}
