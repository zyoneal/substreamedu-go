import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SubtitleService } from '../../services/SubtitleService';
import { AuthService } from '../../services/AuthService';
import styles from './css/SubtitlesPage.module.css';
import { useIntl } from 'react-intl';
import { ChevronRight, Upload, X, Trash2, Loader2 } from 'lucide-react';
import { Button, EmptyState, Input, PageHeader, Row, RowList } from '../ui';
import { usePixzenTheme } from '../HomePage/pixzen/usePixzenTheme';

interface SubtitleDto {
	name: string;
}

const SubtitlesPage: React.FC = () => {
	usePixzenTheme();
	const [subtitles, setSubtitles] = useState<SubtitleDto[]>([]);
	const [isLoading, setIsLoading] = useState(true);
	const [searchQuery, setSearchQuery] = useState('');
	const [error, setError] = useState<string>('');
	const [deletingName, setDeletingName] = useState<string | null>(null);
	const fileInput = React.useRef<HTMLInputElement>(null);
	const searchInput = React.useRef<HTMLInputElement>(null);
	const [uploading, setUploading] = useState(false);
	const intl = useIntl();

	const fetchSubtitles = async () => {
		setIsLoading(true);
		setError('');
		if (!AuthService.getUserEmail()) {
			setSubtitles([]);
			setIsLoading(false);
			return;
		}
		try {
			const resources = await SubtitleService.fetchAllSubtitles();
			setSubtitles(Array.isArray(resources) ? resources : []);
		} catch {
			setError(intl.formatMessage({ id: 'subs.listFailed', defaultMessage: 'Failed to load subtitles. Please try again later.' }));
		} finally {
			setIsLoading(false);
		}
	};

	const validateFileName = (fileName: string) => {
		const validNameRegex = /^[a-zA-Z0-9._-]+$/;
		if (!validNameRegex.test(fileName)) {
			return intl.formatMessage({ id: 'subs.badName', defaultMessage: 'Invalid file name. Please use alphanumeric characters, dots, and underscores only.' });
		}
		if (fileName.length > 50) {
			return intl.formatMessage({ id: 'subs.longName', defaultMessage: 'File name is too long. Please use a shorter name (less than 50 characters).' });
		}
		return '';
	};

	const handleFileUpload = async (files: FileList | null) => {
		if (uploading || !files || !files[0]) return;
		const file = files[0];

		const fileNameValidationError = validateFileName(file.name);
		if (fileNameValidationError) {
			setError(fileNameValidationError);
			return;
		}

		setUploading(true);
		setError('');
		try {
			const formData = new FormData();
			formData.append('file', file);

			await SubtitleService.uploadSubtitles(formData);
			setSearchQuery('');
			await fetchSubtitles();
		} catch {
			setError(intl.formatMessage({ id: 'subs.uploadFailed', defaultMessage: 'Failed to upload subtitles. Please try again.' }));
		} finally {
			setUploading(false);
		}
	};

	const deleteSubtitlesByName = async (name: string) => {
		if (deletingName) return;
		setDeletingName(name);
		setError('');
		try {
			await SubtitleService.deleteSubtitlesByName(name);
			setSubtitles((prevResources) =>
				prevResources.filter((resource) => resource.name !== name)
			);
		} catch {
			setError(intl.formatMessage({ id: 'subs.deleteFailed', defaultMessage: 'Could not delete subtitles. Please try again.' }));
		} finally {
			setDeletingName(null);
		}
	};

	useEffect(() => {
		fetchSubtitles();
	}, []);

	const query = searchQuery.trim().toLowerCase();
	const filteredResources = subtitles.filter(file => file.name.toLowerCase().includes(query));
	const uploadLabel = intl.formatMessage({ id: 'uploadSubtitles', defaultMessage: 'Upload subtitles' });
	const searchLabel = intl.formatMessage({ id: 'searchSubtitle', defaultMessage: 'Search subtitle by name' });
	const busy = uploading || isLoading || deletingName !== null;

	return (
		<div className={styles.container}>
			<div className="pixzenGrain" aria-hidden="true" />
			<div className={styles.content}>
				<PageHeader
					title={intl.formatMessage({ id: 'nav.Subtitles', defaultMessage: 'Subtitles' })}
					actions={
						<Button type="button" disabled={busy} aria-busy={uploading} onClick={() => fileInput.current?.click()}>
							{uploading ? <Loader2 className={styles.spinner} aria-hidden /> : <Upload aria-hidden />}
							{uploadLabel}
						</Button>
					}
				/>
				<input
					ref={fileInput}
					hidden
					type="file"
					accept=".srt,.vtt"
					aria-label={uploadLabel}
					disabled={busy}
					onChange={event => {
						handleFileUpload(event.target.files);
						event.target.value = '';
					}}
				/>
				{error && <p role="alert" className={styles.errorMessage}>{error}</p>}
				{isLoading ? (
					<p role="status">{intl.formatMessage({ id: 'subs.loading', defaultMessage: 'Loading subtitles...' })}</p>
				) : subtitles.length > 0 ? (
					<>
						<div className={styles.toolbar}>
							<div className={styles.search}>
								<Input ref={searchInput} aria-label={searchLabel} placeholder={searchLabel}
									className="pr-12 max-sm:h-11" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
								{searchQuery && (
									<Button type="button" size="icon" variant="ghost" className={styles.clear}
										aria-label={intl.formatMessage({ id: 'common.clearSearch', defaultMessage: 'Clear search query' })}
										onClick={() => { setSearchQuery(''); searchInput.current?.focus(); }}>
										<X aria-hidden />
									</Button>
								)}
							</div>
							{filteredResources.length > 0 && (
								<span role="status">
									{intl.formatMessage({ id: 'subs.fileCount', defaultMessage: '{count, plural, one {# file} other {# files}}' }, { count: filteredResources.length })}
								</span>
							)}
						</div>
						{filteredResources.length === 0 ? (
							<EmptyState compact title={intl.formatMessage({ id: 'subs.noResults', defaultMessage: 'No results for “{query}”' }, { query: searchQuery })} />
						) : (
							<RowList>
								{filteredResources.map(({ name }) => (
									<Row key={name} className={styles.fileRow}
										title={
											<Link to={`/subtitles/${encodeURIComponent(name)}`} className={styles.fileLink}>
												{name} <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
											</Link>
										}
										trailing={
											<Button type="button" size="icon" variant="ghost" className={styles.deleteButton}
												aria-label={intl.formatMessage({ id: 'subs.delete', defaultMessage: 'Delete {name}' }, { name })}
												disabled={busy} onClick={() => deleteSubtitlesByName(name)}>
												{deletingName === name ? <Loader2 className={styles.deleteSpinner} aria-hidden /> : <Trash2 aria-hidden />}
											</Button>
										}
									/>
								))}
							</RowList>
						)}
					</>
				) : !error && (
					<EmptyState
						title={intl.formatMessage({ id: 'subs.empty', defaultMessage: 'No subtitles yet' })}
						description={intl.formatMessage({ id: 'subs.emptyHint', defaultMessage: 'Upload your first subtitle file (.srt or .vtt) to begin reading and translating.' })}
					/>
				)}
			</div>
		</div>
	);
};

export default SubtitlesPage;
