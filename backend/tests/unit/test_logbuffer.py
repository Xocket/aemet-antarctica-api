"""Unit tests for the ring-buffer log handler (R4)."""

from __future__ import annotations

import logging

from app.core.logbuffer import RingBufferHandler


def make_logger(handler: RingBufferHandler) -> logging.Logger:
    logger = logging.getLogger("logbuffer-test")
    logger.handlers = [handler]
    logger.setLevel(logging.DEBUG)
    logger.propagate = False
    return logger


class TestRingBufferHandler:
    def test_captures_records_newest_last(self) -> None:
        handler = RingBufferHandler(capacity=10)
        logger = make_logger(handler)
        logger.info("first")
        logger.warning("second")

        entries = handler.snapshot()
        assert len(entries) == 2
        assert entries[0].message == "first"
        assert entries[1].message == "second"
        assert entries[1].level == "WARNING"

    def test_capacity_evicts_oldest(self) -> None:
        handler = RingBufferHandler(capacity=3)
        logger = make_logger(handler)
        for index in range(5):
            logger.info("message-%d", index)

        messages = [entry.message for entry in handler.snapshot()]
        assert messages == ["message-2", "message-3", "message-4"]

    def test_min_level_filter(self) -> None:
        handler = RingBufferHandler(capacity=10)
        logger = make_logger(handler)
        logger.debug("noise")
        logger.info("info-line")
        logger.error("error-line")

        warnings_up = handler.snapshot(min_level="warning")
        assert [entry.message for entry in warnings_up] == ["error-line"]

    def test_limit_returns_most_recent(self) -> None:
        handler = RingBufferHandler(capacity=10)
        logger = make_logger(handler)
        for index in range(6):
            logger.info("line-%d", index)

        tail = handler.snapshot(limit=2)
        assert [entry.message for entry in tail] == ["line-4", "line-5"]

    def test_request_id_attached_when_present(self) -> None:
        handler = RingBufferHandler(capacity=10)
        logger = make_logger(handler)
        logger.info("with-id", extra={"request_id": "abc-123"})
        logger.info("without-id")

        entries = handler.snapshot()
        assert entries[0].request_id == "abc-123"
        assert entries[1].request_id is None

    def test_as_dict_shape(self) -> None:
        handler = RingBufferHandler(capacity=10)
        logger = make_logger(handler)
        logger.info("hello")

        entry = handler.snapshot()[0]
        payload = entry.as_dict()
        assert set(payload.keys()) == {"timestamp", "level", "logger", "message", "request_id"}
