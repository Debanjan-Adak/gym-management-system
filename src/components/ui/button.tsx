import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-full border border-transparent bg-clip-padding text-sm font-bold whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform] duration-[var(--dur-press)] outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:scale-[0.97] motion-reduce:active:scale-100 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      // Same look as btn() in components/shared/styles.ts: primary = the accent, the one main action.
      variant: {
        default: "bg-accent text-accent-foreground hover:brightness-110",
        outline: "border-2 border-accent bg-[color-mix(in_oklab,var(--accent)_12%,transparent)] text-foreground hover:bg-[color-mix(in_oklab,var(--accent)_26%,transparent)] aria-expanded:bg-[color-mix(in_oklab,var(--accent)_26%,transparent)]",
        secondary: "border-2 border-accent bg-[color-mix(in_oklab,var(--accent)_12%,transparent)] text-foreground hover:bg-[color-mix(in_oklab,var(--accent)_26%,transparent)]",
        ghost: "text-muted-foreground hover:bg-foreground/10 hover:text-foreground aria-expanded:bg-foreground/10",
        destructive:
          "border-[var(--danger)] bg-[color-mix(in_oklab,var(--danger)_14%,transparent)] text-[var(--danger)] hover:bg-[color-mix(in_oklab,var(--danger)_24%,transparent)]",
        link: "text-foreground underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 gap-2 px-6 [&_svg:not([class*='size-'])]:size-5",
        xs: "h-11 gap-1 px-3 text-xs [&_svg:not([class*='size-'])]:size-4",
        sm: "h-11 gap-2 px-4 [&_svg:not([class*='size-'])]:size-5",
        lg: "h-12 gap-2 px-6 text-base [&_svg:not([class*='size-'])]:size-5",
        icon: "size-11 [&_svg:not([class*='size-'])]:size-5",
        "icon-xs": "size-11 [&_svg:not([class*='size-'])]:size-4",
        "icon-sm": "size-11 [&_svg:not([class*='size-'])]:size-4",
        "icon-lg": "size-12 [&_svg:not([class*='size-'])]:size-5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
