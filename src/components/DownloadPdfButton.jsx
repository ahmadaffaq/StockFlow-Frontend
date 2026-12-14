import React, { useState } from 'react';
import { Button, Snackbar } from '@mui/material';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';

// The one "Download PDF" button used on report pages. `onDownload` builds and
// saves the file (see utils/reportPdf.js); errors are shown instead of failing silently.
export default function DownloadPdfButton({ onDownload, disabled = false, label = 'Download PDF', sx }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleClick = async () => {
    setBusy(true);
    setError('');
    try {
      // Let the button show its busy state before the (synchronous) PDF build.
      await new Promise((resolve) => setTimeout(resolve, 30));
      await onDownload();
    } catch (downloadError) {
      console.error('PDF download failed:', downloadError);
      setError('Could not create the PDF. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        variant="contained"
        startIcon={<PictureAsPdfOutlinedIcon />}
        onClick={handleClick}
        disabled={disabled || busy}
        sx={{ textTransform: 'none', fontWeight: 600, borderRadius: 2, whiteSpace: 'nowrap', ...sx }}
      >
        {busy ? 'Preparing PDF…' : label}
      </Button>
      <Snackbar open={Boolean(error)} autoHideDuration={5000} onClose={() => setError('')} message={error} />
    </>
  );
}
