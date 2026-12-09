import React, {useEffect, useState} from 'react';
import {downloadPhoto} from './cloud-wardrobe';

export function WardrobePhoto({item}) {
  const [photo, setPhoto] = useState(null);
  useEffect(() => {
    if (!item.photoPath) return;
    const controller = new AbortController();
    let url;
    downloadPhoto(item.photoPath, controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setPhoto({path: item.photoPath, url});
    }).catch(() => {
      if (!controller.signal.aborted) setPhoto({path: item.photoPath, failed: true});
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [item.photoPath]);

  const current = photo?.path === item.photoPath ? photo : null;
  const src = item.image || current?.url;
  return <img src={src} alt={current?.failed ? `Фото недоступно: ${item.name}` : item.name}/>;
}
