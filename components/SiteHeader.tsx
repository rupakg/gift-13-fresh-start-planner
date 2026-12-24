import { config } from "../lib/gift";

export default function SiteHeader() {
  return (
    <header className="site-header">
      <div className="container">
        <a className="site-brand" href={config.hubUrl || "#"}>{config.seriesName}</a>
      </div>
    </header>
  );
}
