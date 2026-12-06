import { cache } from "react";

import { loadEveryone } from "./advance";
import type { DayString } from "./dates";

/**
 * Everyone's nights across the year ahead, read once per request however many
 * month cards the timeline renders.
 *
 * Months with an Outing read its Availability, later months read Advance
 * Availability, so each card shows everyone's dots wherever they were tapped.
 */
export const everyoneFor = cache((today: DayString) => loadEveryone(today));
