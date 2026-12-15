export const MAX_DISPLAY_NAME_LENGTH = 80;
export const MAX_AVATAR_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_AVATAR_DATA_URL_BYTES = 200 * 1024;
export const AVATAR_TARGET_SIZE = 256;

export const ALLOWED_AVATAR_MIME_TYPES = new Set([
    'image/png',
    'image/jpeg',
    'image/webp',
]);

export const getProfileInitial = (displayName?: string | null, email?: string | null): string => {
    const name = (displayName || '').trim();
    if (name) {
        return Array.from(name)[0].toUpperCase();
    }
    const mail = (email || '').trim();
    return mail ? Array.from(mail)[0].toUpperCase() : 'U';
};

export const validateDisplayNameInput = (value: string): string | null => {
    const trimmed = value.trim();
    if (Array.from(trimmed).length > MAX_DISPLAY_NAME_LENGTH) {
        return `Display name must be at most ${MAX_DISPLAY_NAME_LENGTH} characters.`;
    }
    for (const char of trimmed) {
        const code = char.charCodeAt(0);
        if (code < 32 || code === 127) {
            return 'Display name contains invalid characters.';
        }
    }
    return null;
};

export const validateAvatarFile = (file: File): string | null => {
    if (!ALLOWED_AVATAR_MIME_TYPES.has(file.type)) {
        return 'Please choose a PNG, JPEG, or WebP image.';
    }
    if (file.size > MAX_AVATAR_FILE_BYTES) {
        return 'Image file must be smaller than 5 MB.';
    }
    return null;
};

const readFileAsDataURL = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                resolve(reader.result);
            } else {
                reject(new Error('Could not read image file.'));
            }
        };
        reader.onerror = () => reject(new Error('Could not read image file.'));
        reader.readAsDataURL(file);
    });

const loadImage = (src: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Could not decode image file.'));
        img.src = src;
    });

export const processAvatarFile = async (file: File): Promise<string> => {
    const validationError = validateAvatarFile(file);
    if (validationError) {
        throw new Error(validationError);
    }

    const rawDataUrl = await readFileAsDataURL(file);
    const img = await loadImage(rawDataUrl);

    const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    if (side <= 0) {
        throw new Error('Selected image has invalid dimensions.');
    }

    const sx = Math.floor(((img.naturalWidth || img.width) - side) / 2);
    const sy = Math.floor(((img.naturalHeight || img.height) - side) / 2);

    const canvas = document.createElement('canvas');
    canvas.width = AVATAR_TARGET_SIZE;
    canvas.height = AVATAR_TARGET_SIZE;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
        throw new Error('Your browser could not process this image.');
    }

    ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_TARGET_SIZE, AVATAR_TARGET_SIZE);

    const qualities = [0.85, 0.72, 0.58];
    for (const quality of qualities) {
        let output = canvas.toDataURL('image/webp', quality);
        if (!output.startsWith('data:image/webp;base64,')) {
            output = canvas.toDataURL('image/jpeg', quality);
        }
        if (output.length <= MAX_AVATAR_DATA_URL_BYTES) {
            return output;
        }
    }

    throw new Error('Compressed image is still too large. Please choose a simpler image.');
};
