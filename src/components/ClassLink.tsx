import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import dataService from '../services/dataService';
import { linkClass } from '@/lib/utils';

interface ClassLinkProps {
  /** Class type to link to. */
  name: string;
  /** Rendered name (e.g. with search highlights). Defaults to `name`. */
  children?: React.ReactNode;
}

/**
 * "Go to a class": the one form for anything that names another class.
 * It keeps the search and category (`?q=&tag=`) the user is browsing with.
 * A name that is not a current class renders as plain text.
 */
const ClassLink: React.FC<ClassLinkProps> = ({ name, children = name }) => {
  const { search } = useLocation();
  if (!dataService.getClassByName(name)) return <>{children}</>;

  return (
    <Link className={linkClass} to={{ pathname: `/class/${name}`, search }}>
      {children}
    </Link>
  );
};

export default ClassLink;
