import React, { useState, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FiArrowLeft, FiFile } from 'react-icons/fi';
import SafeIcon from '../common/SafeIcon';
import PageNav from '../common/PageNav';
import { LoadingSpinner } from '../components/LoadingSpinner';
import NotFound from './NotFound';
import { sanitizeHtml } from '../utils/sanitizeHtml';
import { plainTextToHtml } from '../lib/textToHtml';
import { getVideoEmbedUrl } from '../utils/videoEmbed';
import { getClassPageBySlug, getWeekByNumber, getWeekFiles } from '../services/classPagesService';

const ClassWeekPage = () => {
  const { slug, weekNumber } = useParams();
  const [classPage, setClassPage] = useState(null);
  const [week, setWeek] = useState(null);
  const [files, setFiles] = useState([]);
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
        const weekRow = await getWeekByNumber(page.id, Number(weekNumber));
        if (!weekRow) {
          if (!cancelled) setNotFound(true);
          return;
        }
        const weekFiles = await getWeekFiles(weekRow.id).catch(() => []);
        if (cancelled) return;
        setClassPage(page);
        setWeek(weekRow);
        setFiles(weekFiles);
      } catch (error) {
        console.error('Error loading class week:', error);
        if (!cancelled) setNotFound(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [slug, weekNumber]);

  if (loading) {
    return (
      <div className="min-h-screen bg-accent py-12 flex items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (notFound || !classPage || !week) {
    return <NotFound />;
  }

  return (
    <div className="min-h-screen bg-accent py-12 relative">
      <PageNav />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <Link
          to={`/classes/${classPage.slug}`}
          className="inline-flex items-center gap-2 text-primary hover:underline mb-6"
        >
          <SafeIcon icon={FiArrowLeft} className="h-4 w-4" />
          Back to {classPage.title}
        </Link>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="card-clay rounded-lg shadow-md overflow-hidden"
        >
          <div className="p-8 md:p-10">
            <p className="text-sm text-primary font-extrabold uppercase tracking-wide mb-2">Week {week.week_number}</p>
            <h1 className="text-2xl md:text-3xl font-extrabold text-text-primary mb-6">{week.title}</h1>

            {week.video_url && (
              <div className="aspect-video bg-gray-200 rounded-lg overflow-hidden mb-6">
                <iframe
                  src={getVideoEmbedUrl(week.video_url)}
                  title={week.title}
                  className="w-full h-full"
                  frameBorder="0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                ></iframe>
              </div>
            )}

            {week.audio_url && (
              <audio controls src={week.audio_url} className="w-full mb-6" />
            )}

            {week.content?.trim() && (
              <div
                className="text-text-primary prose prose-sm max-w-none rendered-content"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(plainTextToHtml(week.content)) }}
              />
            )}

            {files.length > 0 && (
              <div className="mt-6 pt-6 border-t border-accent">
                <h2 className="text-lg font-extrabold text-text-primary mb-3">Files</h2>
                <div className="flex flex-col gap-2">
                  {files.map((f) => (
                    <a
                      key={f.id}
                      href={f.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-primary hover:underline"
                    >
                      <SafeIcon icon={FiFile} className="h-4 w-4 flex-shrink-0" />
                      <span>{f.label}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default ClassWeekPage;
