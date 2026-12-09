import {
  LexiconData,
  LexiconClass,
  LexiconTag,
  DataGroup,
  CommonPattern,
  ClassRelationship,
} from '../types/lexicon';
import lexiconData from '../data/lexicon.json';
import { searchClasses, searchCommonPatterns, searchDataGroups } from './searchService';

class DataService {
  private lexicon: LexiconData;

  constructor() {
    this.lexicon = lexiconData as unknown as LexiconData;
  }

  getAllClasses(): LexiconClass[] {
    return this.lexicon.classes
      .filter(cls => !cls.is_deprecated)
      .sort((a, b) => a.type.localeCompare(b.type));
  }

  getTags(): LexiconTag[] {
    return this.lexicon.tags || [];
  }

  getAllData(): LexiconData {
    return this.lexicon;
  }

  getClassesForTag(tagName: string): LexiconClass[] {
    const tag = this.lexicon.tags?.find(t => t.name === tagName);
    if (!tag) return [];

    return this.lexicon.classes
      .filter(cls => !cls.is_deprecated && tag.classes.includes(cls.type))
      .sort((a, b) => a.type.localeCompare(b.type));
  }

  getClassesForLanguage(languageName: string): LexiconClass[] {
    return this.lexicon.classes.filter(
      cls =>
        !cls.is_deprecated &&
        (cls.type.toLowerCase().includes(languageName.toLowerCase()) ||
          cls.container_name.toLowerCase().includes(languageName.toLowerCase()))
    );
  }

  getClassesForSchema(
    languageName: string,
    productApiIdentifier: string,
    schemaType: string
  ): LexiconClass[] {
    return this.lexicon.classes.filter(cls => {
      if (cls.is_deprecated) return false;

      const matchesLanguage = cls.type.toLowerCase().includes(languageName.toLowerCase());
      const matchesProduct = cls.container_name
        .toLowerCase()
        .includes(productApiIdentifier.toLowerCase());
      const matchesSchema = cls.type.toLowerCase().includes(schemaType.toLowerCase());

      return matchesLanguage || matchesProduct || matchesSchema;
    });
  }

  getClassesForCustomerApi(
    languageName: string,
    productApiIdentifier: string,
    schemaType: string,
    outputLanguage: string
  ): LexiconClass[] {
    return this.lexicon.classes.filter(cls => {
      if (cls.is_deprecated) return false;

      const matchesLanguage = cls.type.toLowerCase().includes(languageName.toLowerCase());
      const matchesProduct = cls.container_name
        .toLowerCase()
        .includes(productApiIdentifier.toLowerCase());
      const matchesSchema = cls.type.toLowerCase().includes(schemaType.toLowerCase());
      const matchesOutput = cls.type.toLowerCase().includes(outputLanguage.toLowerCase());

      return matchesLanguage || matchesProduct || matchesSchema || matchesOutput;
    });
  }

  getClassByName(className: string): LexiconClass | undefined {
    return this.getClassesByName(className)[0];
  }

  /** Every current definition of a class name: a few names are defined in more than one container. */
  getClassesByName(className: string): LexiconClass[] {
    return this.lexicon.classes.filter(cls => cls.type === className && !cls.is_deprecated);
  }

  /**
   * Every relationship that starts at this class (outbound) or ends at it (inbound).
   * Two sources: the class's own `relationships`, and the data groups, whose edges name
   * both ends. `groups` lists the data groups an edge appears in (none for a class-level one).
   */
  getClassRelationships(className: string): {
    outbound: ClassRelationship[];
    inbound: ClassRelationship[];
  } {
    const outbound = new Map<string, ClassRelationship>();
    const inbound = new Map<string, ClassRelationship>();
    const add = (
      edges: Map<string, ClassRelationship>,
      name: string,
      other: string,
      group?: string,
      comment?: string
    ) => {
      const key = `${name} ${other}`;
      const edge = edges.get(key) ?? { name, other, groups: [] };
      if (group && !edge.groups.includes(group)) edge.groups.push(group);
      if (comment) edge.comment = comment;
      edges.set(key, edge);
    };

    for (const cls of this.getAllClasses()) {
      if (cls.is_deprecated) continue;
      for (const [name, rel] of Object.entries(cls.relationships || {})) {
        if (cls.deprecated_relationships?.[name]) continue;
        for (const target of rel.targets || []) {
          if (cls.type === className) add(outbound, name, target, undefined, rel.comment);
          else if (target === className) add(inbound, name, cls.type, undefined, rel.comment);
        }
      }
    }
    for (const group of this.getAllDataGroups()) {
      for (const rel of group.relationships) {
        if (group.deprecated_relationships?.includes(rel.relationship_type)) continue;
        if (rel.from === className) add(outbound, rel.relationship_type, rel.to, group.label);
        else if (rel.to === className) add(inbound, rel.relationship_type, rel.from, group.label);
      }
    }

    const sorted = (edges: Map<string, ClassRelationship>) =>
      [...edges.values()].sort(
        (a, b) => a.other.localeCompare(b.other) || a.name.localeCompare(b.name)
      );
    return { outbound: sorted(outbound), inbound: sorted(inbound) };
  }

  /** Up to `limit` classes whose name is a near match for `name` (same fuzzy matching as search). */
  suggestClassNames(name: string, limit = 3): string[] {
    return searchClasses(this.getAllClasses(), name)
      .filter(cls => cls._searchMatches?.some(m => m.type === 'class' && m.field === 'type'))
      .slice(0, limit)
      .map(cls => cls.type);
  }

  getAllDataGroups(): DataGroup[] {
    return this.lexicon.data_groups || [];
  }

  getDataGroupsForTag(tagName: string): DataGroup[] {
    // Show data groups for blockchain tag and when viewing all classes
    const normalized = tagName.toLowerCase();
    if (normalized !== 'blockchain' && normalized !== 'all') return [];
    return this.getAllDataGroups();
  }

  getAllCommonPatterns(): CommonPattern[] {
    return this.lexicon.common_patterns || [];
  }

  getCommonPatternsForSearch(searchTerm: string): CommonPattern[] {
    return searchCommonPatterns(this.getAllCommonPatterns(), searchTerm);
  }

  filterDataGroupsForSearch(dataGroups: DataGroup[], searchTerm: string): DataGroup[] {
    return searchDataGroups(dataGroups, searchTerm);
  }

  filterClassesForSearch(classes: LexiconClass[], searchTerm: string): LexiconClass[] {
    return searchClasses(classes, searchTerm);
  }
}

export default new DataService();
