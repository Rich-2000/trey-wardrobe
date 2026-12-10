/** Re-mounts on every navigation, so each store page fades in. Opacity only: no transform,
 *  so fixed elements inside pages (sticky add-to-bag bar, drawers) keep their position. */
export default function StoreTemplate({ children }: { children: React.ReactNode }) {
  return <div className="sv-page">{children}</div>;
}
