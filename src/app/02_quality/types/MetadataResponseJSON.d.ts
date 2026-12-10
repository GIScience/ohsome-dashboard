import {BaseResponseJSON} from './BaseResponseJSON';
import {
  RawAttributeMetadata,
  RawIndicatorMetadata,
  RawQualityDimensionMetadata,
  RawTopicMetadata
} from './types';

export interface MetadataResponseJSON extends BaseResponseJSON {
  result: MetadataResultJSON;
}

export type TopicKey = string;
export type IndicatorKey = string;
export type QualityDimensionKey = string;

interface MetadataResultJSON {
  attributes: Record<[topicKey: string], Record<[attributeKey:string], RawAttributeMetadata>>,
  topics: Record<TopicKey, RawTopicMetadata>,
  indicators: Record<IndicatorKey, RawIndicatorMetadata>,
  qualityDimensions: Record<QualityDimensionKey, RawQualityDimensionMetadata>,
}
