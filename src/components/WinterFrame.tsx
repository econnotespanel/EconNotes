import WinterSnow from './WinterSnow';

/** Shared decoration. The calendar is controlled by SiteConfigProvider on the root element. */
export function WinterGarland({ menu = false }: { menu?: boolean }) {
  return <div className={menu ? 'econ-winter-garland econ-winter-garland-menu' : 'econ-winter-garland econ-winter-garland-global'} aria-hidden="true">
    <div className="econ-winter-garland-wire" />
  </div>;
}

export default function WinterFrame() {
  return (
    <div className="econ-winter-frame" aria-hidden="true">
      <WinterGarland />
      <WinterSnow placement="world" />
    </div>
  );
}
