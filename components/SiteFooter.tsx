import { config } from "../lib/gift";

type Props = { gift: { n: number } };

export default function SiteFooter({ gift }: Props) {
  return (
    <footer className="site-footer">
      <div className="container">
        <p>{config.disclaimer}</p>
        <div className="footer-links">
          <a href={config.licenseUrl} target="_blank" rel="noopener">MIT License</a>
          <a href={config.hubUrl || "#"} target="_blank" rel="noopener">All the gifts</a>
          <span className="badge">Gift {gift.n}</span>{/* never show a total */}
        </div>
        <p className="footer-credit">
          Made with <span role="img" aria-label="love">{"\u2764\uFE0F"}</span> by{" "}
          <a href={config.author.url} target="_blank" rel="noopener">{config.author.name}</a>
        </p>
        <div className="footer-links footer-follow">
          <span>Follow:</span>
          {config.author.follow.map((f, i) => (
            <span key={f.url} style={{ display: "contents" }}>
              {i > 0 && <span aria-hidden="true">|</span>}
              <a href={f.url} target="_blank" rel="noopener">{f.label}</a>
            </span>
          ))}
        </div>
      </div>
    </footer>
  );
}
