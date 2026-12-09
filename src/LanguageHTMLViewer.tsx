import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import dataService from './services/dataService';
import LexiconClassViewer from './components/LexiconClassViewer';
import SiteHeader from './components/SiteHeader';
import { Input } from '@/components/ui/input';
import { LexiconClass } from './types/lexicon';

const LanguageHTMLViewer = () => {
  const { language_name } = useParams<{ language_name: string }>();

  const [searchTerm, setSearchTerm] = useState('');
  const [classes, setClasses] = useState<LexiconClass[]>([]);
  const [filteredClasses, setFilteredClasses] = useState<LexiconClass[]>([]);

  useEffect(() => {
    if (language_name) {
      const lexiconClasses = dataService.getClassesForLanguage(language_name);
      setClasses(lexiconClasses);
      setFilteredClasses(lexiconClasses);
    }
  }, [language_name]);

  useEffect(() => {
    const filtered = dataService.filterClassesForSearch(classes, searchTerm);
    setFilteredClasses(filtered);
  }, [searchTerm, classes]);

  return (
    <>
      <SiteHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-[1180px] px-4 pt-6 pb-24 outline-none sm:px-6"
      >
        <div role="search" className="sm:max-w-md">
          <Input
            type="text"
            aria-label="Search classes"
            placeholder="Search..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>
        <h2 className="sr-only">Classes</h2>
        <div className="mt-6">
          <LexiconClassViewer classes={filteredClasses} />
        </div>
      </main>
    </>
  );
};

export default LanguageHTMLViewer;
