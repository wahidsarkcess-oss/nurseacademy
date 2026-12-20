import { coreSampleLessons } from "./lessons-core";
import { protocolLessons } from "./lessons-protocols";
import { sampleLessons as firstSampleLessons, type SampleLesson } from "./lessons";

/** Every sample lesson, in the order they are seeded. */
export const allSampleLessons: SampleLesson[] = [...firstSampleLessons, ...coreSampleLessons, ...protocolLessons];
