import { DialogOpen } from "@/wailsjs/go/app/App";
import { app } from "@/wailsjs/go/models";

export type OpenOptions = {
  title?: string;
  directory?: boolean;
  multiple?: boolean;
  defaultPath?: string;
  filters?: { name: string; extensions: string[] }[];
};

/** Native open dialog. Returns [] when cancelled. */
export async function openDialog(o: OpenOptions = {}): Promise<string[]> {
  const res = await DialogOpen(
    app.OpenDialogOptions.createFrom({
      title: o.title ?? "",
      directory: o.directory ?? false,
      multiple: o.multiple ?? false,
      defaultPath: o.defaultPath ?? "",
      filters: o.filters ?? []
    })
  );
  return res ?? [];
}
