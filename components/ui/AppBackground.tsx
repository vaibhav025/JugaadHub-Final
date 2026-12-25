// Fixed, decorative backdrop behind every page: the theme background plus two
// very soft, slow-drifting washes of the theme's secondary/accent greens.
export default function AppBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-background">
      <div className="absolute -left-[15%] -top-[20%] h-[50vmax] w-[50vmax] rounded-full bg-accent/40 blur-[140px] animate-drift dark:bg-accent/10" />
      <div className="absolute -bottom-[25%] -right-[15%] h-[45vmax] w-[45vmax] rounded-full bg-secondary blur-[140px] animate-drift-slow dark:bg-secondary/40" />
    </div>
  );
}
