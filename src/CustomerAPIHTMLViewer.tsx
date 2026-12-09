import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import dataService from './services/dataService';
import LexiconClassViewer from './components/LexiconClassViewer';
import SiteHeader from './components/SiteHeader';
import { Input } from '@/components/ui/input';
import { LexiconClass } from './types/lexicon';

const CustomerAPIHTMLViewer = () => {
  const { language_name, product_api_identifier, schema_type, output_language } = useParams<{
    language_name: string;
    product_api_identifier: string;
    schema_type: string;
    output_language: string;
  }>();

  const [searchTerm, setSearchTerm] = useState('');
  const [classes, setClasses] = useState<LexiconClass[]>([]);
  const [filteredClasses, setFilteredClasses] = useState<LexiconClass[]>([]);

  useEffect(() => {
    if (language_name && product_api_identifier && schema_type && output_language) {
      const lexiconClasses = dataService.getClassesForCustomerApi(
        language_name,
        product_api_identifier,
        schema_type,
        output_language
      );
      setClasses(lexiconClasses);
      setFilteredClasses(lexiconClasses);
    }
  }, [language_name, product_api_identifier, schema_type, output_language]);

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

export default CustomerAPIHTMLViewer;
