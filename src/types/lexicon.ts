export interface LexiconProperty {
  type: string | string[];
  /** A value the transform supplies rather than reads, so its work ledger need not map it. */
  work_exempt?: boolean;
  enum?: string[];
  comment?: string;
  pattern?: string;
  format?: string;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  properties?: Record<string, LexiconProperty>;
  patternProperties?: Record<string, LexiconProperty>;
  additionalProperties?: LexiconProperty | boolean;
  items?: LexiconProperty;
  minItems?: number;
  uniqueItems?: boolean;
  minProperties?: number;
  required?: boolean;
  optional?: boolean; // New field to mark properties as optional
  oneOf?: LexiconProperty[];
  allOf?: LexiconProperty[];
  const?: string | number | boolean | null;
  not?: LexiconProperty;
}

export interface LexiconRelationship {
  targets?: string[];
  comment?: string;
}

/** One edge of the class graph, seen from one class: `other` is the class at the far end. */
export interface ClassRelationship {
  name: string;
  other: string;
  /** Data groups that define this edge; empty when it comes from the class's own relationships. */
  groups: string[];
  comment?: string;
}

export interface SearchMatch {
  type: 'class' | 'property' | 'relationship';
  field: string;
  value: string;
  score: number;
  isFuzzy?: boolean;
  nestedPath?: string;
  matchedEnumValue?: string;
}

export interface LexiconClass {
  type: string;
  container_name: string;
  is_deprecated: boolean;
  deprecated_properties: Record<string, true | string[]>; // true = whole property deprecated, array = specific enum values deprecated
  deprecated_relationships?: Record<string, true>; // true = whole relationship deprecated
  description?: string;
  source_url?: {
    type: string;
    format: string;
    comment?: string;
  };
  properties: Record<string, LexiconProperty>;
  relationships?: Record<string, LexiconRelationship>;
  required?: string[];
  example?: Record<string, unknown>;
  examples?: Array<Record<string, unknown>>;
  allOf?: Array<Record<string, unknown>>;
  _searchMatches?: SearchMatch[];
}

export interface LexiconTag {
  name: string;
  classes: string[];
}

export interface DataGroupRelationship {
  type: string;
  from: string;
  to: string;
  relationship_type: string;
  allOf?: Array<Record<string, unknown>>;
}

export interface DataGroup {
  label: string;
  relationships: DataGroupRelationship[];
  deprecated_relationships?: string[];
  required?: string[];
  one_to_many_relationships?: string[];
  /** Every class that cites its source must also link the work ledger that mapped it. */
  cited_entities_require_work?: boolean;
  example?: Record<string, unknown>;
  _searchMatches?: SearchMatch[];
}

export interface CommonPattern {
  type: string;
  format?: string; // Some patterns have format at top level
  properties: {
    type: string;
    pattern?: string;
    format?: string; // Some patterns have format nested in properties
    description: string;
  };
  _searchMatches?: SearchMatch[];
}

export interface LexiconData {
  classes: LexiconClass[];
  tags: LexiconTag[];
  data_groups: DataGroup[];
  common_patterns: CommonPattern[];
}
