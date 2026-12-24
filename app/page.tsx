import { gift, config } from "../lib/gift";
import Trail from "../components/Trail";
import Planner from "../components/Planner";
import ShareButton from "../components/ShareButton";

export default function Page() {
  return (
    <>
      <section className="hero screen-only">
        <div className="hero-text">
          <p className="eyebrow">{config.seriesName}</p>
          <h1 className="fx-fade-rise">{gift.name}</h1>
          <p className="lead fx-fade-rise" style={{ ["--i" as string]: 1 }}>
            Turn a resolution into a plan you can follow. Write it as five clear parts, set three milestones, check in once a week and print the whole thing. Free, private and kept on your device.
          </p>
        </div>
        <div className="hero-art fx-fade-rise" style={{ ["--i" as string]: 2 }}><Trail /></div>
      </section>
      <Planner />
      <div className="screen-only"><ShareButton title={gift.name} /></div>
    </>
  );
}
