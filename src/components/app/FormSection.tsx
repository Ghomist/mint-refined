import type { ComponentType, ReactNode } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

/**
 * 表单页的一个分区卡片：图标 + 标题 + [徽标] + 说明，下面放 <SchemaForm> 或任意内容。
 * 表单页 = <FormPage> 里一串 FormSection。
 *
 * `id` 给 SectionNav / useScrollSpy 定位用（自带 scroll-mt-4）。
 */
export default function FormSection({
  id,
  title,
  icon: Icon,
  description,
  badge,
  actions,
  children
}: {
  id?: string;
  title: ReactNode;
  icon?: ComponentType<{ className?: string }>;
  description?: ReactNode;
  badge?: ReactNode;
  /** 标题行右侧的小操作（重置本节、帮助链接） */
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Card id={id} className="scroll-mt-4 gap-4 bg-card/92 py-5">
      <CardHeader className="px-5">
        <CardTitle className="flex items-center gap-2.5 text-[15px]">
          {Icon && (
            <span className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Icon className="size-4" />
            </span>
          )}
          {title}
          {badge && (
            <Badge variant="secondary" className="text-xs">
              {badge}
            </Badge>
          )}
          {actions && (
            <span className="ml-auto flex items-center gap-1">{actions}</span>
          )}
        </CardTitle>
        {description && (
          <CardDescription className="break-all">{description}</CardDescription>
        )}
      </CardHeader>
      <CardContent className="px-5">{children}</CardContent>
    </Card>
  );
}
