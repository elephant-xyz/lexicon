import { Plugin } from 'vite';
import * as fs from 'fs/promises';
import * as path from 'path';
import { LexiconData } from '../../src/types/lexicon';
import {
  generateBlockchainCatalog,
  generateJSONSchemaForClass,
  generateJSONSchemaForRelationship,
  generateJSONSchemaForDataGroup,
  workDependenciesForDataGroup,
  fieldWorkRulesForDataGroup,
} from './generator.mjs';

export {
  generateBlockchainCatalog,
  generateJSONSchemaForClass,
  generateJSONSchemaForRelationship,
  generateJSONSchemaForDataGroup,
  workDependenciesForDataGroup,
  fieldWorkRulesForDataGroup,
};

interface JSONSchemaGeneratorOptions {
  lexiconPath: string;
  outputDir: string;
}

export function jsonSchemaGeneratorPlugin(options: JSONSchemaGeneratorOptions): Plugin {
  return {
    name: 'json-schema-generator',
    async buildStart() {
      // Skip schema generation during test runs
      if (process.env.VITEST || process.env.NODE_ENV === 'test') {
        return;
      }

      // Local schema generation for tests and the Legacy git view.
      // Production IPFS pinning + IPNS manifest publication runs in scripts/publish-ipfs.mjs
      // via .github/workflows/publish.yml on merges to main.
      const lexiconContent = await fs.readFile(options.lexiconPath, 'utf-8');
      const lexiconData: LexiconData = JSON.parse(lexiconContent);

      if (!lexiconData.tags.some(tag => tag.name === 'blockchain')) {
        return;
      }

      await fs.mkdir(options.outputDir, { recursive: true });
      await generateBlockchainCatalog(lexiconData, {
        concurrency: 8,
        strict: false,
        emit: async ({ fileName, canonical }) => {
          await fs.writeFile(path.join(options.outputDir, fileName), canonical);
          return { cid: '', uploaded: false };
        },
      });
    },
  };
}
