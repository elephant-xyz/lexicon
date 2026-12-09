import React from 'react';
import HTMLViewer from './HTMLViewer';
import { Routes, Route } from 'react-router-dom';
import LanguageHTMLViewer from './LanguageHTMLViewer';
import CustomerAPIHTMLViewer from './CustomerAPIHTMLViewer';
import AllClassesViewer from './AllClassesViewer';

const App: React.FC = () => {
  return (
    <div>
      {/* Focuses <main> directly: a real #hash jump would add a history entry per use. */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-foreground"
        onClick={e => {
          e.preventDefault();
          const main = document.getElementById('main-content');
          // On a phone's list screen the entry pane is hidden: the list is the content
          const content =
            main && window.getComputedStyle(main).display === 'none'
              ? document.getElementById('lexicon-nav')
              : main;
          content?.focus();
        }}
      >
        Skip to content
      </a>
      <Routes>
        {/* One shell for the list and every entry, so the sidebar and search survive navigation */}
        <Route element={<AllClassesViewer />}>
          <Route path="/" element={null} />
          <Route path="/class/:name" element={null} />
          <Route path="/group/:name" element={null} />
          <Route path="/pattern/:name" element={null} />
        </Route>
        <Route
          path="/:language_name/:product_api_identifier/:schema_type/:output_language"
          element={<CustomerAPIHTMLViewer />}
        />
        <Route
          path="/:language_name/:product_api_identifier/:schema_type"
          element={<HTMLViewer />}
        />
        <Route path="/:language_name" element={<LanguageHTMLViewer />} />
      </Routes>
      {/* Shared polite live region; written through announce() in utils/a11y */}
      <div id="live-region" role="status" className="sr-only" />
    </div>
  );
};

export default App;
