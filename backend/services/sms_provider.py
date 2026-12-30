from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime, timezone
import logging
from pathlib import Path
import httpx
from config.settings import Settings

logger = logging.getLogger(__name__)


@dataclass
class SmsDispatchResult:
    delivered: bool
    provider: str
    dev_mode: bool = False
    error_message: str | None = None


class SmsProvider(ABC):
    @abstractmethod
    def send_otp(self, mobile_number: str, otp: str, purpose: str) -> SmsDispatchResult:
        raise NotImplementedError


class ConfiguredHttpSmsProvider(SmsProvider):
    """Real SMS provider adapter used only when webhook URL and API key are configured."""

    def __init__(self, webhook_url: str, api_key: str) -> None:
        self.webhook_url = webhook_url
        self.api_key = api_key

    def send_otp(self, mobile_number: str, otp: str, purpose: str) -> SmsDispatchResult:
        try:
            response = httpx.post(
                self.webhook_url,
                headers={"Authorization": f"Bearer {self.api_key}"},
                json={
                    "to": mobile_number,
                    "purpose": purpose,
                    "message": f"Your CivicResolve verification OTP is {otp}. Valid for 5 minutes.",
                },
                timeout=10.0,
            )
            if 200 <= response.status_code < 300:
                return SmsDispatchResult(delivered=True, provider="http_webhook")
            return SmsDispatchResult(
                delivered=False,
                provider="http_webhook",
                error_message=f"SMS gateway returned HTTP {response.status_code}.",
            )
        except httpx.HTTPError as exc:
            logger.error("SMS gateway transport error (%s).", type(exc).__name__)
            return SmsDispatchResult(
                delivered=False,
                provider="http_webhook",
                error_message="Failed to reach configured SMS gateway.",
            )


class DevLocalOtpProvider(SmsProvider):
    """
    Strictly local development-only OTP sink.
    Refuses to run in production and never returns OTPs in HTTP responses.
    """

    def __init__(self, log_path: str) -> None:
        self.log_path = Path(log_path)

    def send_otp(self, mobile_number: str, otp: str, purpose: str) -> SmsDispatchResult:
        timestamp = datetime.now(timezone.utc).isoformat()
        line = f"[{timestamp}] DEV_OTP purpose={purpose} mobile=******{mobile_number[-4:]} otp={otp}\n"
        self.log_path.parent.mkdir(parents=True, exist_ok=True)
        with self.log_path.open("a", encoding="utf-8") as f:
            f.write(line)
        return SmsDispatchResult(delivered=True, provider="dev_local_file", dev_mode=True)


class UnconfiguredSmsProvider(SmsProvider):
    """Fail-closed provider: never falsely reports that an OTP was sent."""

    def send_otp(self, mobile_number: str, otp: str, purpose: str) -> SmsDispatchResult:
        return SmsDispatchResult(
            delivered=False,
            provider="none",
            error_message=(
                "No SMS provider is configured. Configure SMS credentials or enable "
                "local development OTP mode in a non-production environment."
            ),
        )


def get_sms_provider(settings: Settings) -> SmsProvider:
    if settings.sms_provider == "http_webhook":
        if settings.sms_webhook_url and settings.sms_api_key:
            return ConfiguredHttpSmsProvider(
                webhook_url=settings.sms_webhook_url,
                api_key=settings.sms_api_key,
            )
        return UnconfiguredSmsProvider()

    # Guard against accidentally enabling dev OTP in production
    if settings.enable_dev_otp:
        if settings.environment == "production":
            logger.critical(
                "CIVIC_API_ENABLE_DEV_OTP cannot be enabled when CIVIC_API_ENVIRONMENT=production."
            )
            return UnconfiguredSmsProvider()
        return DevLocalOtpProvider(settings.dev_otp_log_path)

    return UnconfiguredSmsProvider()
