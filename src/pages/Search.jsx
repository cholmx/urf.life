import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FiSearch, FiInbox } from 'react-icons/fi';
import SafeIcon from '../common/SafeIcon';
import PageNav from '../common/PageNav';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { searchSite } from '../utils/siteSearch';

const Search = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  const [inputValue, setInputValue] = useState(initialQuery);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState(false);
  // Guards against a slower, earlier search's response landing after a
  // faster, later one and overwriting it with stale results - only the
  // most recently STARTED search's own response is ever applied.
  const requestIdRef = useRef(0);

  const runSearch = useCallback(async (query) => {
    const requestId = ++requestIdRef.current;
    if (!query.trim()) {
      setResults([]);
      setSearched(false);
      setError(false);
      return;
    }
    setLoading(true);
    setError(false);
    try {
      const data = await searchSite(query);
      if (requestId !== requestIdRef.current) return;
      setResults(data);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      console.error('Error searching site:', err);
      setResults([]);
      setError(true);
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setSearched(true);
      }
    }
  }, []);

  useEffect(() => {
    runSearch(initialQuery);
  }, [initialQuery, runSearch]);

  const handleSubmit = (e) => {
    e.preventDefault();
    setSearchParams(inputValue.trim() ? { q: inputValue.trim() } : {});
  };

  const groupedResults = results.reduce((groups, result) => {
    if (!groups[result.label]) groups[result.label] = [];
    groups[result.label].push(result);
    return groups;
  }, {});

  return (
    <div className="min-h-screen bg-accent py-12 relative">
      <PageNav hideSearch />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-10">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="flex items-center justify-center space-x-4 mb-1"
          >
            <SafeIcon icon={FiSearch} className="h-8 w-8 text-primary" />
            <h1 className="text-3xl md:text-4xl">Search</h1>
          </motion.div>
          <motion.p
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.1 }}
            className="text-base page-subtitle"
          >
            Find announcements, sermons, events, classes, resources, and more
          </motion.p>
        </div>

        <form onSubmit={handleSubmit} className="mb-10">
          <div className="relative">
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Search the site..."
              autoFocus
              className="w-full px-5 py-4 pr-14 rounded-2xl border border-accent shadow-modern text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <button
              type="submit"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-primary text-white hover:bg-primary-dark transition-colors"
              title="Search"
            >
              <SafeIcon icon={FiSearch} className="h-4 w-4" />
            </button>
          </div>
        </form>

        {loading && (
          <div className="text-center py-12">
            <LoadingSpinner size="lg" className="justify-center mb-4" />
            <p className="text-text-primary font-inter">Searching...</p>
          </div>
        )}

        {!loading && searched && error && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="card-clay rounded-2xl shadow-modern p-16 text-center"
          >
            <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-5">
              <SafeIcon icon={FiInbox} className="h-9 w-9 text-primary" />
            </div>
            <h2 className="text-xl font-bold text-text-primary mb-2">Search Failed</h2>
            <p className="text-text-light max-w-xs mx-auto">
              Something went wrong running that search. Please try again.
            </p>
          </motion.div>
        )}

        {!loading && searched && !error && results.length === 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="card-clay rounded-2xl shadow-modern p-16 text-center"
          >
            <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-5">
              <SafeIcon icon={FiInbox} className="h-9 w-9 text-primary" />
            </div>
            <h2 className="text-xl font-bold text-text-primary mb-2">No Results</h2>
            <p className="text-text-light max-w-xs mx-auto">
              Nothing matched "{initialQuery}". Try a different word or phrase.
            </p>
          </motion.div>
        )}

        {!loading && results.length > 0 && (
          <div className="space-y-8">
            {Object.entries(groupedResults).map(([label, items]) => (
              <div key={label}>
                <h2 className="text-sm font-bold uppercase tracking-wide text-text-light mb-3">{label}</h2>
                <div className="card-clay rounded-2xl shadow-modern divide-y divide-accent overflow-hidden">
                  {items.map((item) => (
                    <Link
                      key={`${item.type}-${item.id}`}
                      to={item.url}
                      className="block p-5 hover:bg-accent/40 transition-colors"
                    >
                      <h3 className="text-lg text-text-primary mb-1">{item.title}</h3>
                      {item.snippet && (
                        <p className="text-sm text-text-light">{item.snippet}</p>
                      )}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Search;
