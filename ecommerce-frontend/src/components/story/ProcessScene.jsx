import { Search, Package, Truck } from "lucide-react";
import { STORY } from "../../lib/storyConfig";
import { DepthStill } from "./DepthJourney";

const STEP_ICONS = [Search, Package, Truck];

function ProcessScene() {
    const steps = STORY.process.steps;

    return (
        <section
            id="story"
            className="scene scene--process"
            data-tone="dark"
            data-step="0"
        >
            <div className="scene__sticky">
                <div className="scene__stage" data-depth-anchor>
                    <DepthStill kind="parcel" />
                </div>

                <div className="steps">
                    <div className="steps__track" role="list">
                        <div className="steps__line"><i /></div>
                        {steps.map((s, i) => {
                            const Icon = STEP_ICONS[i];
                            return (
                                <div className="steps__node" data-i={i} key={s.id} role="listitem">
                                    <span className="glass glass--dark" aria-label={s.caption}>
                                        <Icon size={22} strokeWidth={1.9} />
                                    </span>
                                </div>
                            );
                        })}
                    </div>

                    <div className="steps__captions" aria-live="polite">
                        {steps.map((s, i) => (
                            <p data-i={i} key={s.id}>
                                {s.caption}
                                <span className="journey-detail">{[
                                    "Everyday favourites and unexpected finds, thoughtfully brought together.",
                                    "Every detail matters, from the first pick to the final fold.",
                                    "From our shelves to your doorstep, ready for your next discovery."
                                ][i]}</span>
                            </p>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
}

export default ProcessScene;
