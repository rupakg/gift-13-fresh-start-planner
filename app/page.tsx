import { gift } from "../lib/gift";
import FadeRise from "../components/FadeRise";
import DataAsOf from "../components/DataAsOf";
import ShareButton from "../components/ShareButton";
import sample from "../data/sample.json";

export default function Page() {
  return (
    <>
      <FadeRise as="h1">{gift.name}</FadeRise>
      <FadeRise index={1}>
        <p>REPLACE: what this gift does, in a sentence or two.</p>
      </FadeRise>
      {/* App content goes here */}
      <DataAsOf date={sample.dataAsOf} />
      <ShareButton title={gift.name} />
    </>
  );
}
