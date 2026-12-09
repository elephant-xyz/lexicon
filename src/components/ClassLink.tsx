import React from 'react';
import { Link, LinkProps, useLocation } from 'react-router-dom';
import dataService from '../services/dataService';

interface ClassLinkProps extends Omit<LinkProps, 'to'> {
  /** Class type to link to. */
  name: string;
}

/**
 * "Go to a class": the one form for anything that names another class.
 * It keeps the search and category (`?q=&tag=`) the user is browsing with.
 * A name that is not a current class renders as plain text.
 */
const ClassLink: React.FC<ClassLinkProps> = ({
  name,
  className = 'rounded-sm underline decoration-border underline-offset-4 hover:decoration-foreground',
  children = name,
  ...rest
}) => {
  const { search } = useLocation();
  if (!dataService.getClassByName(name)) return <>{children}</>;

  return (
    <Link {...rest} className={className} to={{ pathname: `/class/${name}`, search }}>
      {children}
    </Link>
  );
};

export default ClassLink;
