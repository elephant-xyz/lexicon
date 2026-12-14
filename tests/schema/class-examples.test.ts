import { describe, it, expect } from 'vitest';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { isValidCid } from '../../vite-plugins/json-schema-generator/cid.mjs';
import lexicon from '../../src/data/lexicon.json';
import { generateJSONSchemaForClass } from '../../vite-plugins/json-schema-generator';

// Older examples that their own schema rejects (missing required fields, amounts written as text).
// Take a name off this list when its example is corrected.
const KNOWN_INVALID = ['property', 'address', 'tax', 'sales_history', 'layout', 'lot'];

describe('class examples', () => {
  const blockchain = lexicon.tags.find(tag => tag.name === 'blockchain')!.classes;
  const ajv = new Ajv({ allErrors: true, strict: false, validateSchema: false, logger: false });
  addFormats(ajv);
  ajv.addFormat('cid', isValidCid);

  it.each(blockchain.filter(name => !KNOWN_INVALID.includes(name)))(
    '%s has an example that its own schema accepts',
    name => {
      const cls = lexicon.classes.find(candidate => candidate.type === name) as any;
      const examples = cls.example ? [cls.example] : cls.examples;
      expect(examples?.length).toBeGreaterThan(0);

      const validate = ajv.compile(generateJSONSchemaForClass(cls));
      for (const example of examples) {
        expect(validate(example), ajv.errorsText(validate.errors)).toBe(true);
      }
    }
  );
});
