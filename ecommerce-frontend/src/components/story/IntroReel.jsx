import { useEffect } from "react";
import { MapPin } from "lucide-react";
import { STORY } from "../../lib/storyConfig";
import "./JourneyV3.css";
import DepthJourney, { DepthStill } from "./DepthJourney";

function IntroReel({ onDone }) {
    useEffect(() => { onDone?.(); }, [onDone]);

    return (
        <>
            <section id="top" className="intro journey-intro" data-tone="light">
                <div className="journey-intro__copy">
                    <span className="journey-kicker">THE SHOPEASE COLLECTION</span>
                    <h1>Shop<em>ease</em></h1>
                    <p>{STORY.intro.lineOne}<br />{STORY.intro.lineTwo}</p>
                    <span className="journey-intro__place">
                        <MapPin size={18} aria-hidden="true" /> {STORY.intro.place}
                    </span>
                </div>
                <div className="journey-intro__visual">
                    <div className="journey-intro__anchor" data-depth-anchor>
                        <DepthStill kind="basket" />
                    </div>
                </div>
            </section>

            <DepthJourney />
        </>
    );
}

export default IntroReel;
