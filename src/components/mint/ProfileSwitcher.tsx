import { Check, ChevronsUpDown, Copy, Layers, Pencil, Plus, Share2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { useT } from "@/i18n";
import { useApp } from "@/stores/app";
import { useShallow } from "zustand/react/shallow";
import { createProfile, deleteProfile, renameProfile, switchProfile } from "@/services/profile";
import { prompt } from "@/components/mint/PromptDialog";
import { backend } from "@/backend";
import { copyText } from "@/platform/shell";
import { message } from "@/lib/rockoon-ui/feedback";
import { t as tt } from "@/i18n";

async function exportProfile(name: string) {
  const text = await backend.exportProfile(name);
  await copyText(text);
  message.success(tt("profiles.exported", { n: text.split("\n").filter(Boolean).length }));
}

export default function ProfileSwitcher() {
  const t = useT();
  const names = useApp(useShallow(s => s.profiles?.profiles.map(p => p.name) ?? []));
  const active = useApp(s => s.profiles?.active ?? "");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="h-8 max-w-56 gap-2 px-2.5">
          <Layers className="text-muted-foreground" />
          <span className="truncate">{active}</span>
          <ChevronsUpDown className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-xs text-muted-foreground">{t("profiles.title")}</DropdownMenuLabel>
        {names.map(n => (
          <DropdownMenuItem key={n} onSelect={() => void switchProfile(n)}>
            <Check className={n === active ? "" : "invisible"} />
            <span className="truncate">{n}</span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={async () => {
            const name = await prompt({ title: t("profiles.new"), confirmText: t("common.create") });
            if (name) await createProfile(name);
          }}
        >
          <Plus />
          {t("profiles.new")}
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={async () => {
            const name = await prompt({
              title: t("profiles.duplicate"),
              defaultValue: `${active} (2)`,
              confirmText: t("common.create")
            });
            if (name) await createProfile(name, active);
          }}
        >
          <Copy />
          {t("profiles.duplicate")}
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={async () => {
            const name = await prompt({ title: t("profiles.rename"), defaultValue: active });
            if (name && name !== active) await renameProfile(active, name);
          }}
        >
          <Pencil />
          {t("profiles.rename")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void exportProfile(active)}>
          <Share2 />
          {t("profiles.export")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          disabled={names.length <= 1}
          onSelect={() => void deleteProfile(active)}
        >
          <Trash2 />
          {t("profiles.delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
