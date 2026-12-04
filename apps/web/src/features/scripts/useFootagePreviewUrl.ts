import { useEffect, useState } from 'react'
import { fetchFootageFileBlob } from '../video/footage-api'

export function useFootagePreviewUrl(footageId: string | null | undefined) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!footageId) {
      setPreviewUrl(null)
      setFailed(false)
      return
    }
    let objectUrl: string | null = null
    setFailed(false)
    void fetchFootageFileBlob(footageId)
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob)
        setPreviewUrl(objectUrl)
      })
      .catch(() => {
        setPreviewUrl(null)
        setFailed(true)
      })
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [footageId])

  return { previewUrl, failed }
}