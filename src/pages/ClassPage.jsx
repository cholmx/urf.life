import React, { useState, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FiBookOpen, FiFile, FiChevronRight } from 'react-icons/fi';
import SafeIcon from '../common/SafeIcon';
import PageNav from '../common/PageNav';
import { LoadingSpinner } from '../components/LoadingSpinner';
import NotFound from './NotFound';
import { getClassPageBySlug, getWeeks, getDownloads } from '../services/classPagesService';

const ClassPage = () => {
  const { slug } = useParams();
  const [classPage, setClassPage] = useState(null);
  const [weeks, setWeeks] = useState([]);
  const [downloads, setDownloads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const page = await getClassPageBySlug(slug);
        if (!page) {
          if (!cancelled) setNotFound(true);
          return;
        }
        const [w, d] = await Promise.all([getWeeks(page.id), getDownloads(page.id)]);
        if (cancelled) return;
        setClassPage(page);
        setWeeks(w);
        setDownloads(d);
      } catch (error) {
        console.error('Error loading class page:', error);
        if (!cancelled) setNotFound(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen bg-accent py-12 flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (notFound || !classPage) {
    return <NotFound />;
  }

  return (
    <div className="min-h-screen bg-accent py-12 relative">
      <PageNav />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-10">
          <motion.div
            initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
            className="flex items-center justify-center space-x-4 mb-1"
          >
            <SafeIcon icon={FiBookOpen} className="h-8 w-8 text-primary" />
            <h1 className="text-3xl md:text-4xl font-extrabold">{classPage.title}</h1>
          </motion.div>
          {classPage.description && (
            <motion.p
              initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.1 }}
              className="text-base page-subtitle mt-2"
            >
              {classPage.description}
            </motion.p>
          )}
        </div>

        {downloads.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
            className="card-clay rounded-2xl shadow-md p-6 mb-8"
          >
            <h2 className="text-lg font-extrabold text-text-primary mb-3">Downloads</h2>
            <div className="flex flex-col gap-2">
              {downloads.map((d) => (
                <a
                  key={d.id}
                  href={d.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-primary hover:underline"
                >
                  <SafeIcon icon={FiFile} className="h-4 w-4 flex-shrink-0" />
                  <span>{d.label}</span>
                </a>
              ))}
            </div>
          </motion.div>
        )}

        {weeks.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
            className="card-clay rounded-2xl shadow-modern p-16 text-center"
          >
            <p className="text-text-light">No weeks have been added yet. Check back soon!</p>
          </motion.div>
        ) : (
          <div className="flex flex-col gap-3">
            {weeks.map((week, index) => (
              <motion.div
                key={week.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: index * 0.05 }}
              >
                <Link
                  to={`/classes/${classPage.slug}/${week.week_number}`}
                  className="card-clay rounded-lg shadow-md p-5 flex items-center justify-between hover:shadow-lg transition-shadow"
                >
                  <span className="font-extrabold text-text-primary">Week {week.week_number}: {week.title}</span>
                  <SafeIcon icon={FiChevronRight} className="h-5 w-5 text-text-light flex-shrink-0" />
                </Link>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ClassPage;
