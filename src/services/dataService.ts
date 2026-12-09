import { LexiconData, LexiconClass, LexiconTag, DataGroup, CommonPattern } from '../types/lexicon';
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
    return this.lexicon.classes.find(cls => cls.type === className && !cls.is_deprecated);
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
