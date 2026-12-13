import io
import re
from django.db.models.functions import Length, Substr
from django.http import HttpResponse, StreamingHttpResponse
from pathlib import Path

from django.http import FileResponse
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiTypes, extend_schema
from PIL import Image, UnidentifiedImageError
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.views import APIView

from . import models as m
from .permissions import Scope

DOCUMENTS = "pdf doc docx xls xlsx ppt pptx zip txt py js jsx css html java cpp c sql json md ts".split()


def upload(file, kind="document"):
    limit = 50 if kind == "video" else 8
    if not file.size or file.size > limit * 1024**2:
        raise ValidationError(f"Fayl hajmi 0 dan {limit} MB gacha bo‘lsin.")
    name = Path(file.name).name[-180:]
    ext = name.rsplit(".", 1)[-1].lower()
    data = file.read()
    mime = "application/octet-stream"
    if kind == "video":
        if ext != "mp4" or data[4:8] != b"ftyp":
            raise ValidationError("MP4 fayl kerak.")
        mime = "video/mp4"
    elif ext in ("jpg", "png", "jpeg"):
        try:
            with Image.open(io.BytesIO(data)) as image:
                if (
                    image.format not in ("JPEG", "PNG")
                    or image.width * image.height > 16000000
                ):
                    raise ValueError
                image.verify()
                mime = Image.MIME[image.format]
        except (
            UnidentifiedImageError,
            Image.DecompressionBombError,
            OSError,
            ValueError,
            SyntaxError,
        ):
            raise ValidationError("Rasm yaroqsiz.")
    elif kind == "image" or ext not in DOCUMENTS:
        raise ValidationError("Fayl turi qo‘llanmaydi.")
    elif ext == "pdf" and not data.startswith(b"%PDF-"):
        raise ValidationError("PDF yaroqsiz.")
    elif ext in ("zip", "docx", "xlsx", "pptx") and not data.startswith(b"PK"):
        raise ValidationError("Fayl tarkibi noto‘g‘ri.")
    return m.Asset.objects.create(name=name, content=data, mime=mime)


class Download(APIView):
    @extend_schema(responses={200: OpenApiTypes.BINARY})
    def get(self, request, pk):
        scope = Scope(request.user)
        allowed = m.Profile.objects.filter(user=request.user, avatar_id=pk).exists()
        if scope.staff:
            allowed |= scope.students.filter(profile__avatar_id=pk).exists()
        if scope.admin:
            allowed |= m.Profile.objects.filter(avatar_id=pk).exists()
        for model, field in [
            (m.Course, "cover"),
            (m.Lesson, "cover"),
            (m.Video, "file"),
            (m.Material, "file"),
            (m.Assignment, "file"),
            (m.Submission, "file"),
            (m.Announcement,"file"),
        ]:
            if allowed:
                break
            allowed = scope.visible(model).filter(**{field: pk}).exists()
        if not allowed:
            allowed = m.SubmissionFile.objects.filter(
                asset_id=pk, submission__in=scope.visible(m.Submission)
            ).exists()
        if not allowed:
            raise NotFound()
        assets = m.Asset.objects.filter(pk=pk)
        info = get_object_or_404(assets.annotate(size=Length("content")).values("size", "mime"))
        if info["mime"] == "video/mp4":
            size = info["size"]
            start, end = 0, size - 1
            header = request.headers.get("Range")
            if header:
                match = re.fullmatch(r"bytes=([0-9]{0,18})-([0-9]{0,18})", header)
                if not match or not any(match.groups()):
                    start = size
                elif not match[1]:
                    start = max(0, size - int(match[2]))
                else:
                    start = int(match[1])
                    if match[2]:
                        end = min(end, int(match[2]))
                if start > end:
                    return HttpResponse(status=416, headers={"Content-Range": f"bytes */{size}"})
            def chunks():
                for pos in range(start, end + 1, 512*1024):
                    part = Substr("content", pos+1, min(512*1024, end-pos+1))
                    yield bytes(assets.values_list(part, flat=True).get())
            response = StreamingHttpResponse(chunks(), status=206 if header else 200, content_type=info["mime"])
            response["Accept-Ranges"] = "bytes"
            response["Content-Length"] = end-start+1
            if header:
                response["Content-Range"] = f"bytes {start}-{end}/{size}"
            response["Cache-Control"] = "private, no-store"
            return response
        obj = get_object_or_404(m.Asset, pk=pk)
        response = FileResponse(
            io.BytesIO(obj.content),
            filename=obj.name,
            as_attachment=True,
            content_type=obj.mime,
        )
        response["Cache-Control"] = "private, no-store"
        response["Content-Security-Policy"] = "default-src 'none'; sandbox"
        return response
