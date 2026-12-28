/**
 * @stufftr/place-review/components - Place reviews of other apps (kind 30360) wherever posts are:
 * in feeds, on maps and on places' cards. Without this import nothing asks for the kind.
 */

import '@stufftr/plugin-venue/stub';
import { registerKindPostType } from '@stufftr/manifest/kindPostTypes';
import { registerKindPublisher } from '@stufftr/plugins/kindPublishers';
import { registerKindReader } from '@stufftr/plugins/kindReaders';
import { PLACE_REVIEW_ENVELOPE, placeReviewPublisher, placeReviewReader } from './placeReviewType';

registerKindPostType(PLACE_REVIEW_ENVELOPE);
registerKindReader(placeReviewReader);
registerKindPublisher(placeReviewPublisher);
