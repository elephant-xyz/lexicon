import Ajv from 'ajv';
import { canonicalize } from 'json-canonicalize';
import { isValidCid } from './cid.mjs';

const SOURCE_LINK = 'source_http_request_has_source_document';

// "cid" identifies the target schema. The slash property holds the linked data CID.
function ipldLink(cid, description, nullable = false) {
  return {
    type: nullable ? ['object', 'null'] : 'object',
    cid,
    description,
    properties: {
      '/': {
        type: 'string',
        format: 'cid',
        pattern: '^(?:Qm[1-9A-HJ-NP-Za-km-z]{44}|ba[a-z2-7]{14,})$',
      },
    },
    required: ['/'],
    additionalProperties: false,
  };
}

function isEffectivelyRequired(property) {
  return (
    property.minimum !== undefined ||
    property.minLength !== undefined ||
    property.minItems !== undefined ||
    property.minProperties !== undefined
  );
}

function isNestedRequired(property) {
  return property.required === true;
}

function mapLexiconTypeToJSONSchema(property) {
  const schema = {};

  // Handle oneOf first (before checking type)
  if (property.oneOf) {
    const isSimpleTypeUnion = property.oneOf.every(
      subSchema =>
        subSchema.type &&
        typeof subSchema.type === 'string' &&
        !subSchema.properties &&
        !subSchema.enum &&
        !subSchema.pattern &&
        !subSchema.format &&
        !subSchema.minLength &&
        !subSchema.minimum &&
        !subSchema.minItems &&
        !subSchema.minProperties &&
        !subSchema.items &&
        !subSchema.additionalProperties
    );

    if (isSimpleTypeUnion) {
      const types = property.oneOf.map(subSchema => subSchema.type);
      schema.type = types.length === 1 ? types[0] : types;
      if (property.comment) {
        schema.description = property.comment;
      }
      return schema;
    } else {
      schema.oneOf = property.oneOf.map(subSchema => mapLexiconTypeToJSONSchema(subSchema));
      if (property.comment) {
        schema.description = property.comment;
      }
      return schema;
    }
  }

  // Handle type arrays (e.g., ["string", "null"])
  if (Array.isArray(property.type)) {
    schema.type = property.type;
  } else {
    switch (property.type) {
      case 'string':
        schema.type = 'string';
        break;
      case 'integer':
        schema.type = 'integer';
        break;
      case 'decimal':
      case 'number':
        schema.type = 'number';
        break;
      case 'boolean':
        schema.type = 'boolean';
        break;
      case 'date':
        schema.type = 'string';
        schema.format = 'date';
        break;
      case 'datetime':
        schema.type = 'string';
        schema.format = 'date-time';
        break;
      case 'object':
        schema.type = 'object';

        if (property.properties) {
          schema.properties = {};
          const requiredProps = [];

          for (const [propName, propDef] of Object.entries(property.properties)) {
            const nestedIsRequired = isNestedRequired(propDef);
            schema.properties[propName] = mapLexiconTypeToJSONSchema(propDef);
            if (nestedIsRequired) {
              requiredProps.push(propName);
            }
          }

          if (requiredProps.length > 0) {
            schema.required = requiredProps;
          }

          if (property.additionalProperties !== undefined) {
            if (typeof property.additionalProperties === 'boolean') {
              schema.additionalProperties = property.additionalProperties;
            } else {
              schema.additionalProperties = mapLexiconTypeToJSONSchema(
                property.additionalProperties
              );
            }
          } else {
            schema.additionalProperties = false;
          }
        }

        if (property.patternProperties) {
          schema.patternProperties = {};

          for (const [pattern, propDef] of Object.entries(property.patternProperties)) {
            schema.patternProperties[pattern] = mapLexiconTypeToJSONSchema(propDef);
          }

          if (!schema.properties && property.additionalProperties === undefined) {
            schema.additionalProperties = false;
          }
        }

        if (property.allOf) {
          schema.allOf = property.allOf.map(subSchema => mapLexiconTypeToJSONSchema(subSchema));
        }

        break;
      case 'array':
        schema.type = 'array';
        if (property.items) {
          schema.items = mapLexiconTypeToJSONSchema(property.items);
        }
        if (property.minItems !== undefined) {
          schema.minItems = property.minItems;
        }
        break;
      default:
        schema.type = 'string';
    }
  }

  // Process constraints for all types (both single and array types)
  if (property.enum) {
    schema.enum = property.enum;
  }
  if (property.pattern) {
    schema.pattern = property.pattern;
  }
  if (property.minLength !== undefined) {
    schema.minLength = property.minLength;
  }
  if (property.maxLength !== undefined) {
    schema.maxLength = property.maxLength;
  }
  if (property.minimum !== undefined) {
    schema.minimum = property.minimum;
  }
  if (property.uniqueItems !== undefined) {
    schema.uniqueItems = property.uniqueItems;
  }
  if (property.format) {
    schema.format = property.format;
  }
  if (property.const !== undefined) {
    schema.const = property.const;
  }
  if (property.not) {
    schema.not = mapLexiconTypeToJSONSchema(property.not);
  }
  if (property.comment) {
    schema.description = property.comment;
  }

  return schema;
}

function generateHTTPRequestValidationRules() {
  return {
    allOf: [
      {
        if: {
          properties: {
            method: {
              enum: ['GET'],
            },
          },
        },
        then: {
          not: {
            anyOf: [
              {
                required: ['body'],
              },
              {
                required: ['json'],
              },
              {
                required: ['headers'],
              },
            ],
          },
        },
      },
      {
        if: {
          properties: {
            method: {
              enum: ['POST', 'PUT', 'PATCH'],
            },
            headers: {
              properties: {
                'content-type': {
                  const: 'application/json',
                },
              },
            },
          },
        },
        then: {
          required: ['json'],
          not: {
            required: ['body'],
          },
        },
      },
      {
        if: {
          properties: {
            method: {
              enum: ['POST', 'PUT', 'PATCH'],
            },
            headers: {
              properties: {
                'content-type': {
                  not: {
                    const: 'application/json',
                  },
                },
              },
            },
          },
        },
        then: {
          required: ['body'],
          not: {
            required: ['json'],
          },
        },
      },
      {
        if: {
          required: ['json'],
        },
        then: {
          properties: {
            headers: {
              required: ['content-type'],
              properties: {
                'content-type': {
                  const: 'application/json',
                },
              },
            },
          },
        },
      },
      {
        if: {
          required: ['body'],
        },
        then: {
          properties: {
            headers: {
              required: ['content-type'],
              properties: {
                'content-type': {
                  not: {
                    const: 'application/json',
                  },
                },
              },
            },
          },
        },
      },
    ],
  };
}

export function generateJSONSchemaForClass(lexiconClass) {
  const properties = {};
  const allRequiredFields = [];
  const deprecatedProps = lexiconClass.deprecated_properties || {};
  const activeProperties = Object.entries(lexiconClass.properties);

  for (const [fieldName, fieldDef] of Object.entries(lexiconClass)) {
    if (
      [
        'type',
        'container_name',
        'is_deprecated',
        'deprecated_properties',
        'description',
        'required',
        'properties',
        'relationships',
      ].includes(fieldName)
    ) {
      continue;
    }

    if (typeof fieldDef === 'object' && fieldDef !== null && 'type' in fieldDef) {
      isEffectivelyRequired(fieldDef);
      properties[fieldName] = mapLexiconTypeToJSONSchema(fieldDef);
      if (!fieldDef.optional) {
        allRequiredFields.push(fieldName);
      }
    }
  }

  for (const [propName, propDef] of activeProperties) {
    if (!propDef.optional) {
      allRequiredFields.push(propName);
    }
    isEffectivelyRequired(propDef);
    const propertySchema = mapLexiconTypeToJSONSchema(propDef);

    const deprecatedValue = deprecatedProps[propName];
    if (deprecatedValue === true) {
      propertySchema.deprecated = true;
    } else if (Array.isArray(deprecatedValue)) {
      propertySchema.deprecated_enum_values = deprecatedValue;
    }

    properties[propName] = propertySchema;
  }

  const baseSchema = {
    $schema: 'https://json-schema.org/draft-07/schema#',
    type: 'object',
    title: lexiconClass.type,
    description: `JSON Schema for ${lexiconClass.type} class in Elephant Lexicon`,
    properties,
    required: allRequiredFields,
    additionalProperties: false,
  };

  if (lexiconClass.allOf) {
    baseSchema.allOf = lexiconClass.allOf;
  }

  if (lexiconClass.type === 'source_http_request') {
    const validationRules = generateHTTPRequestValidationRules();
    return {
      ...baseSchema,
      allOf: [...(baseSchema.allOf || []), ...validationRules.allOf],
    };
  }

  return baseSchema;
}

export function generateJSONSchemaForRelationship(
  relationship,
  classCids,
  { requireCids = false } = {}
) {
  const fromCid = classCids[relationship.from] || '';
  const toCid = classCids[relationship.to] || '';
  if (requireCids && (!fromCid || !toCid)) {
    throw new Error(
      `Relationship ${relationship.from}_to_${relationship.to} is missing class CID(s): from=${fromCid || '(empty)'}, to=${toCid || '(empty)'}`
    );
  }

  const schema = {
    $schema: 'https://json-schema.org/draft-07/schema#',
    type: 'object',
    title: `${relationship.from}_to_${relationship.to}`,
    description: `JSON Schema for relationship from ${relationship.from} to ${relationship.to}`,
    properties: {
      from: ipldLink(fromCid, `Reference to ${relationship.from} class schema`),
      to: ipldLink(toCid, `Reference to ${relationship.to} class schema`),
    },
    required: ['from', 'to'],
    additionalProperties: false,
  };

  if (Array.isArray(relationship.allOf) && relationship.allOf.length > 0) {
    // Entity rules apply after the CLI resolves both endpoint links.
    schema.if = { properties: { from: { required: ['/'] }, to: { required: ['/'] } } };
    schema.else = { allOf: relationship.allOf };
  }

  return schema;
}

// Classes that describe where a record came from rather than a value read from it. A source
// document has nothing to map them from, so they cite a source without a work ledger.
const WORK_EXEMPT_CLASSES = new Set(['work', 'source_http_request', 'source_document', 'file']);

/**
 * For a data group with `cited_entities_require_work`, every class that cites its source
 * (`<class>_has_source_http_request`) must also link the work ledger that mapped it
 * (`<class>_has_work`). Returns draft-07 `dependencies` for the relationships object, or null.
 */
export function workDependenciesForDataGroup(dataGroup) {
  if (!dataGroup.cited_entities_require_work) return null;
  const declared = new Set((dataGroup.relationships || []).map(rel => rel.relationship_type));
  const dependencies = {};
  for (const type of [...declared].sort()) {
    const match = /^(.+)_has_source_http_request$/.exec(type);
    if (!match || WORK_EXEMPT_CLASSES.has(match[1])) continue;
    const work = `${match[1]}_has_work`;
    if (!declared.has(work)) {
      throw new Error(
        `Data group "${dataGroup.label}" requires work for cited entities, but declares "${type}" without "${work}"`
      );
    }
    dependencies[type] = {
      description: `A cited ${match[1]} must link the work ledger that mapped it`,
      required: [work],
      properties: { [work]: { not: { type: 'null' } } },
    };
  }
  return dependencies;
}

/**
 * For a data group with `cited_entities_require_work`, a work-linked entity's non-null fields must each be
 * named in its work ledger's `labels.<class>.fields`: a value written without a map() read no longer
 * validates. A field whose definition sets `work_exempt` (a value the transform supplies rather than reads,
 * such as a constant state code) is left out, as are the classes in WORK_EXEMPT_CLASSES.
 *
 * Each rule sits on `<class>_has_work` and compares its `from` (the entity) with its `to` (the ledger), so it
 * applies where the validator replaces links with the blocks they name, as `elephant-cli --validate` does.
 * A validator that checks one block at a time sees bare links, never meets the `if`, and accepts as before.
 * For a one-to-many link, a field set on any entity must be mapped by any of the linked ledgers: a ledger
 * records fields per class, not per entity. Returns draft-07 subschemas for the relationships object, or null.
 */
export function fieldWorkRulesForDataGroup(dataGroup, classes) {
  if (!dataGroup.cited_entities_require_work || !Array.isArray(classes)) return null;
  const oneToMany = new Set(dataGroup.one_to_many_relationships || []);
  const rules = [];
  const types = new Set((dataGroup.relationships || []).map(rel => rel.relationship_type));
  for (const type of [...types].sort()) {
    const match = /^(.+)_has_work$/.exec(type);
    if (!match || WORK_EXEMPT_CLASSES.has(match[1])) continue;
    const cls = match[1];
    const definition = classes.find(candidate => candidate.type === cls);
    if (!definition) continue;
    for (const field of Object.keys(definition.properties || {}).sort()) {
      if (definition.properties[field]?.work_exempt) continue;
      // Terse on purpose: County carries a rule per field and must stay one raw IPFS block (256 KiB).
      const set = {
        required: ['from'],
        properties: {
          from: { required: [field], properties: { [field]: { not: { type: 'null' } } } },
        },
      };
      const mapped = {
        required: ['to'],
        properties: {
          to: {
            required: ['labels'],
            properties: {
              labels: {
                required: [cls],
                properties: {
                  [cls]: { required: ['fields'], properties: { fields: { required: [field] } } },
                },
              },
            },
          },
        },
      };
      const rule = oneToMany.has(type)
        ? { if: { type: 'array', contains: set }, then: { contains: mapped } }
        : { if: { type: 'object', ...set }, then: mapped };
      rules.push({ properties: { [type]: rule } });
    }
  }
  return rules.length ? rules : null;
}

function isOneToManyRelationship(relationshipType, oneToManyRelationships) {
  if (!relationshipType) return false;
  return oneToManyRelationships.includes(relationshipType);
}

export function generateJSONSchemaForDataGroup(
  dataGroup,
  relationshipCidsMap,
  allDataGroupLabels,
  { strict = false, blockchainClasses = null, classes = null } = {}
) {
  const relationshipProperties = {};
  const requiredRelationships = [];

  const dataGroupRequired = dataGroup.required || [];
  const oneToManyRelationships = dataGroup.one_to_many_relationships || [];
  const deprecatedRelationships = dataGroup.deprecated_relationships || [];

  Object.entries(relationshipCidsMap).forEach(
    ([mapKey, { relKey: explicitRelKey, cid, relationshipType }]) => {
      const key = explicitRelKey || mapKey;
      if (strict && Object.hasOwn(relationshipProperties, relationshipType)) {
        throw new Error(
          `Data group "${dataGroup.label}" defines duplicate relationship_type "${relationshipType}" (${key})`
        );
      }

      const isOneToMany = isOneToManyRelationship(relationshipType, oneToManyRelationships);
      const isRequired = dataGroupRequired.includes(relationshipType);
      const isDeprecated = deprecatedRelationships.includes(relationshipType);

      const baseRelationshipSchema = isOneToMany
        ? {
            type: isRequired ? 'array' : ['array', 'null'],
            items: ipldLink(cid, `Reference to ${key} relationship schema`),
            minItems: 1,
            description: isRequired
              ? `Array of references to ${key} relationship schemas (required)`
              : `Array of references to ${key} relationship schemas (can be null)`,
          }
        : ipldLink(
            cid,
            `Reference to ${key} relationship schema (${isRequired ? 'required' : 'can be null'})`,
            !isRequired
          );

      if (isDeprecated) {
        baseRelationshipSchema.deprecated = true;
      }

      relationshipProperties[relationshipType] = baseRelationshipSchema;

      if (isRequired) {
        requiredRelationships.push(relationshipType);
      }
    }
  );

  if (strict) {
    const declaredRels = Array.isArray(dataGroup.relationships) ? dataGroup.relationships : [];
    const declaredByType = new Map();
    for (const rel of declaredRels) {
      const rt = rel.relationship_type || `has_${rel.to}`;
      declaredByType.set(rt, rel);
    }
    for (const req of dataGroupRequired) {
      const decl = declaredByType.get(req);
      if (!decl) {
        throw new Error(
          `Data group "${dataGroup.label}" requires "${req}", which is not declared in its relationships`
        );
      }
      if (
        blockchainClasses &&
        blockchainClasses.has(decl.from) &&
        blockchainClasses.has(decl.to) &&
        !Object.hasOwn(relationshipProperties, req)
      ) {
        throw new Error(
          `Data group "${dataGroup.label}" requires blockchain relationship "${req}", which was not emitted`
        );
      }
    }
  }

  if (dataGroup.label !== 'Seed' && !requiredRelationships.includes(SOURCE_LINK)) {
    throw new Error(`Data group "${dataGroup.label}" must require "${SOURCE_LINK}"`);
  }

  // Check the emitted property as well as its declaration. An untagged endpoint can drop a link.
  const source = relationshipProperties[SOURCE_LINK];
  const declaration = dataGroup.relationships.find(rel => rel.relationship_type === SOURCE_LINK);
  if (
    (source || declaration) &&
    (!source?.items ||
      source.deprecated ||
      declaration?.from !== 'source_http_request' ||
      declaration.to !== 'source_document')
  ) {
    throw new Error(
      `Data group "${dataGroup.label}" must define "${SOURCE_LINK}" as a one-to-many relationship from source_http_request to source_document`
    );
  }

  const workDependencies = workDependenciesForDataGroup(dataGroup);
  const fieldWorkRules = fieldWorkRulesForDataGroup(dataGroup, classes);

  return {
    $schema: 'https://json-schema.org/draft-07/schema#',
    type: 'object',
    title: dataGroup.label,
    description: `JSON Schema for ${dataGroup.label} data group`,
    properties: {
      label: {
        type: 'string',
        description: 'Data group label',
        enum: allDataGroupLabels,
      },
      relationships: {
        type: 'object',
        properties: relationshipProperties,
        required: requiredRelationships,
        additionalProperties: false,
        ...(workDependencies ? { dependencies: workDependencies } : {}),
        ...(fieldWorkRules ? { allOf: fieldWorkRules } : {}),
        description: 'Object of relationships in this data group, keyed by relationship_type',
      },
    },
    required: ['label', 'relationships'],
    additionalProperties: false,
  };
}

/** Run `items` with at most `concurrency` in flight, preserving result order. */
async function mapConcurrent(items, concurrency, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  };
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(concurrency, items.length)) }, worker)
  );
  return results;
}

/**
 * Shared 3-pass orchestrator used by both the Vite plugin (local files) and scripts/publish-ipfs.mjs
 * (Filebase IPFS pinning + manifest generation).
 *
 * Calls `emit({ key, fileName, canonical, schema, type, isExample })` for each object and expects
 * `{ cid, uploaded }` back.
 */
export async function generateBlockchainCatalog(
  lexiconData,
  { emit, validateSchema = null, concurrency = 4, strict = false } = {}
) {
  const blockchainTag = lexiconData.tags?.find(tag => tag.name === 'blockchain');
  if (!blockchainTag) {
    throw new Error('No blockchain tag found in lexicon data');
  }

  const manifest = {};
  const stats = { total: 0, uploaded: 0, reused: 0 };

  const recordManifestEntry = (key, entry) => {
    if (strict && Object.hasOwn(manifest, key)) {
      const prev = manifest[key];
      if (prev.ipfsCid !== entry.ipfsCid || prev.type !== entry.type) {
        throw new Error(
          `Manifest key collision for "${key}": existing=${JSON.stringify(prev)}, new=${JSON.stringify(entry)}`
        );
      }
      throw new Error(`Duplicate manifest key emitted: "${key}"`);
    }
    manifest[key] = entry;
  };

  const emitObject = async descriptor => {
    if (validateSchema && !descriptor.isExample) {
      validateSchema(descriptor.schema, descriptor.fileName);
    }
    const result = await emit(descriptor);
    stats.total += 1;
    if (result.uploaded) stats.uploaded += 1;
    else stats.reused += 1;
    return result.cid;
  };

  // Validate blockchain tag entries
  const seenClassNames = new Set();
  const classItems = [];
  for (const className of blockchainTag.classes) {
    if (seenClassNames.has(className)) {
      if (strict) {
        throw new Error(`Duplicate class "${className}" in blockchain tag`);
      }
      continue;
    }
    seenClassNames.add(className);
    const lexiconClass = lexiconData.classes.find(c => c.type === className);
    if (!lexiconClass) {
      if (strict) {
        throw new Error(`Blockchain tag references undefined class "${className}"`);
      }
      continue;
    }
    classItems.push({ className, lexiconClass });
  }

  // Pass 1: Classes and class examples
  const classResults = await mapConcurrent(
    classItems,
    concurrency,
    async ({ className, lexiconClass }) => {
      const schema = generateJSONSchemaForClass(lexiconClass);
      const schemaCid = await emitObject({
        key: className,
        fileName: `${className}.json`,
        canonical: canonicalize(schema),
        schema,
        type: 'class',
        isExample: false,
      });
      const exampleCid = lexiconClass.example
        ? await emitObject({
            key: `${className}_example`,
            fileName: `${className}_example.json`,
            canonical: canonicalize(lexiconClass.example),
            schema: lexiconClass.example,
            type: 'class',
            isExample: true,
          })
        : null;
      return { className, schemaCid, exampleCid };
    }
  );

  const classCids = {};
  for (const { className, schemaCid, exampleCid } of classResults) {
    classCids[className] = schemaCid;
    recordManifestEntry(className, { ipfsCid: schemaCid, type: 'class' });
    if (exampleCid !== null) {
      recordManifestEntry(`${className}_example`, { ipfsCid: exampleCid, type: 'class' });
    }
  }

  // Pass 2: Relationships and relationship examples
  const allLexiconClassNames = new Set((lexiconData.classes || []).map(c => c.type));
  const uniqueRelationships = new Map();
  for (const dataGroup of lexiconData.data_groups) {
    if (!Array.isArray(dataGroup.relationships)) continue;
    const seenGroupRelTypes = new Set();
    for (const relationship of dataGroup.relationships) {
      const rt = relationship.relationship_type || `has_${relationship.to}`;
      if (strict && seenGroupRelTypes.has(rt)) {
        throw new Error(
          `Data group "${dataGroup.label}" defines duplicate relationship_type "${rt}"`
        );
      }
      seenGroupRelTypes.add(rt);

      if (strict) {
        if (!allLexiconClassNames.has(relationship.from)) {
          throw new Error(
            `Data group "${dataGroup.label}" relationship "${rt}" references undefined class "${relationship.from}"`
          );
        }
        if (!allLexiconClassNames.has(relationship.to)) {
          throw new Error(
            `Data group "${dataGroup.label}" relationship "${rt}" references undefined class "${relationship.to}"`
          );
        }
      }

      if (seenClassNames.has(relationship.from) && seenClassNames.has(relationship.to)) {
        const relKey = `${relationship.from}_to_${relationship.to}`;
        const existing = uniqueRelationships.get(relKey);
        if (!existing) {
          uniqueRelationships.set(relKey, {
            relationship,
            dataGroupLabel: dataGroup.label,
            relationshipTypes: new Set([rt, `has_${relationship.to}`]),
          });
        } else {
          if (
            strict &&
            canonicalize(existing.relationship.allOf || []) !==
              canonicalize(relationship.allOf || [])
          ) {
            throw new Error(
              `Relationship "${relKey}" has conflicting allOf rules across data groups "${existing.dataGroupLabel}" and "${dataGroup.label}"`
            );
          }
          existing.relationshipTypes.add(rt);
          existing.relationshipTypes.add(`has_${relationship.to}`);
        }
      }
    }
  }

  const relationshipClass = lexiconData.classes.find(c => c.type === 'relationship');
  const relationshipExamples = relationshipClass?.examples || [];
  const ajv = new Ajv({ strict: false, validateSchema: false });
  ajv.addFormat('cid', isValidCid);
  const matchedExamples = new Set();

  const relEntries = [...uniqueRelationships.entries()];
  const relResults = await mapConcurrent(
    relEntries,
    concurrency,
    async ([relKey, { relationship, relationshipTypes }]) => {
      const relSchema = generateJSONSchemaForRelationship(relationship, classCids, {
        requireCids: strict,
      });
      const relCid = await emitObject({
        key: relKey,
        fileName: `${relKey}.json`,
        canonical: canonicalize(relSchema),
        schema: relSchema,
        type: 'relationship',
        isExample: false,
      });

      const examplesForType = relationshipExamples.filter(example =>
        relationshipTypes.has(example.type)
      );
      const exampleEntries = [];
      for (const example of examplesForType) {
        // The type selects the relationship schema and is not a field on the wire.
        const { type, ...body } = example;
        if (!ajv.validate(relSchema, body)) {
          throw new Error(`Invalid relationship example "${type}": ${ajv.errorsText()}`);
        }
        matchedExamples.add(example);
        const exampleKey = `relationship_${type}_example`;
        const exampleCid = await emitObject({
          key: exampleKey,
          fileName: `${relKey}_${example.type}_example.json`,
          canonical: canonicalize(body),
          schema: body,
          type: 'class',
          isExample: true,
        });
        exampleEntries.push({ key: exampleKey, cid: exampleCid });
      }
      return { relKey, relCid, exampleEntries };
    }
  );

  if (strict) {
    const unmatched = relationshipExamples.filter(example => !matchedExamples.has(example));
    if (unmatched.length > 0) {
      throw new Error(
        `Relationship examples do not match any blockchain relationship: ${unmatched.map(e => e.type).join(', ')}`
      );
    }
  }

  const relationshipCids = {};
  for (const { relKey, relCid, exampleEntries } of relResults) {
    relationshipCids[relKey] = relCid;
    recordManifestEntry(relKey, { ipfsCid: relCid, type: 'relationship' });
    for (const { key, cid } of exampleEntries) {
      recordManifestEntry(key, { ipfsCid: cid, type: 'class' });
    }
  }

  // Pass 3: Data groups and data group examples
  const allDataGroupLabels = lexiconData.data_groups.map(g => g.label);
  const groupItems = [];
  for (const dataGroup of lexiconData.data_groups) {
    const groupRelationshipCidsMap = {};
    if (Array.isArray(dataGroup.relationships)) {
      for (const relationship of dataGroup.relationships) {
        const relKey = `${relationship.from}_to_${relationship.to}`;
        if (Object.hasOwn(relationshipCids, relKey)) {
          const relationshipType = relationship.relationship_type || `has_${relationship.to}`;
          if (strict && Object.hasOwn(groupRelationshipCidsMap, relationshipType)) {
            throw new Error(
              `Data group "${dataGroup.label}" defines duplicate relationship_type "${relationshipType}" (${relKey})`
            );
          }
          groupRelationshipCidsMap[relationshipType] = {
            relKey,
            cid: relationshipCids[relKey],
            relationshipType,
          };
        }
      }
    }
    if (Object.keys(groupRelationshipCidsMap).length === 0) {
      throw new Error(`Data group "${dataGroup.label}" emitted no valid blockchain relationships`);
    }
    groupItems.push({
      dataGroup,
      groupKey: dataGroup.label.replace(/\s+/g, '_'),
      groupRelationshipCidsMap,
    });
  }

  const groupResults = await mapConcurrent(
    groupItems,
    concurrency,
    async ({ dataGroup, groupKey, groupRelationshipCidsMap }) => {
      const groupSchema = generateJSONSchemaForDataGroup(
        dataGroup,
        groupRelationshipCidsMap,
        allDataGroupLabels,
        { strict, blockchainClasses: seenClassNames, classes: lexiconData.classes }
      );
      if (dataGroup.example && !ajv.validate(groupSchema, dataGroup.example)) {
        throw new Error(`Invalid data group example "${dataGroup.label}": ${ajv.errorsText()}`);
      }
      const groupCid = await emitObject({
        key: groupKey,
        fileName: `${groupKey}.json`,
        canonical: canonicalize(groupSchema),
        schema: groupSchema,
        type: 'dataGroup',
        isExample: false,
      });
      const exampleCid = dataGroup.example
        ? await emitObject({
            key: `${groupKey}_example`,
            fileName: `${groupKey}_example.json`,
            canonical: canonicalize(dataGroup.example),
            schema: dataGroup.example,
            type: 'class',
            isExample: true,
          })
        : null;
      return { groupKey, groupCid, exampleCid };
    }
  );

  for (const { groupKey, groupCid, exampleCid } of groupResults) {
    recordManifestEntry(groupKey, { ipfsCid: groupCid, type: 'dataGroup' });
    if (exampleCid !== null) {
      recordManifestEntry(`${groupKey}_example`, { ipfsCid: exampleCid, type: 'class' });
    }
  }

  const manifestJson = JSON.stringify(manifest, null, 2);
  return { manifest, manifestJson, stats };
}
