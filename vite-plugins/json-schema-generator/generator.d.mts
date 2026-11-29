import type {
  LexiconData,
  LexiconClass,
  DataGroup,
  DataGroupRelationship,
} from '../../src/types/lexicon';

export interface JSONSchema {
  $schema: string;
  type: 'object' | string;
  title: string;
  description: string;
  properties?: Record<string, unknown>;
  required?: string[];
  additionalProperties?: boolean;
  allOf?: unknown[];
  oneOf?: unknown[];
}

export interface RelationshipSchema extends JSONSchema {
  properties: {
    from: {
      type: string;
      cid: string;
      description: string;
    };
    to: {
      type: string | 'array';
      cid?: string;
      items?: {
        type: string;
        cid: string;
        description: string;
      };
      description: string;
    };
  };
}

export interface DataGroupSchema extends JSONSchema {
  properties: {
    label: {
      type: string;
      description: string;
      enum?: string[];
    };
    relationships: {
      type: string;
      properties: Record<
        string,
        {
          type: string | 'array' | (string | 'array')[];
          cid?: string;
          items?: {
            type: string;
            cid: string;
            description: string;
          };
          description: string;
          minItems?: number;
        }
      >;
      required: string[];
      additionalProperties: boolean;
      description: string;
    };
  };
}

export interface EmittedCatalogObject {
  key: string;
  fileName: string;
  canonical: string;
  schema: unknown;
  type: 'class' | 'relationship' | 'dataGroup';
  isExample: boolean;
}

export interface CatalogManifestEntry {
  ipfsCid: string;
  type: 'class' | 'relationship' | 'dataGroup';
}

export function generateJSONSchemaForClass(lexiconClass: LexiconClass): JSONSchema;

export function generateJSONSchemaForRelationship(
  relationship: DataGroupRelationship,
  classCids: Record<string, string>,
  options?: { requireCids?: boolean }
): RelationshipSchema;

export function generateJSONSchemaForDataGroup(
  dataGroup: DataGroup,
  relationshipCidsMap: Record<string, { relKey?: string; cid: string; relationshipType: string }>,
  allDataGroupLabels: string[],
  options?: { strict?: boolean; blockchainClasses?: Set<string> | null }
): DataGroupSchema;

export function generateBlockchainCatalog(
  lexiconData: LexiconData,
  options: {
    emit: (descriptor: EmittedCatalogObject) => Promise<{ cid: string; uploaded: boolean }>;
    validateSchema?: ((schema: unknown, fileName: string) => void) | null;
    concurrency?: number;
    strict?: boolean;
  }
): Promise<{
  manifest: Record<string, CatalogManifestEntry>;
  manifestJson: string;
  stats: { total: number; uploaded: number; reused: number };
}>;
