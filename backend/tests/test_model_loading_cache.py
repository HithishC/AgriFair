from concurrent.futures import ThreadPoolExecutor
from threading import Lock
from time import sleep

from app.services import ml_price_model as service


def test_saved_model_loads_once_for_concurrent_first_requests(tmp_path, monkeypatch):
    model_path = tmp_path / "saved-model.joblib"
    model_path.write_bytes(b"test placeholder")
    loaded_model = object()
    load_calls = []
    calls_lock = Lock()

    def fake_joblib_load(path):
        with calls_lock:
            load_calls.append(path)
        sleep(0.02)
        return loaded_model

    monkeypatch.setattr(service, "MODEL_PATH", model_path)
    monkeypatch.setattr(service, "_MODEL_INSTANCE", None)
    monkeypatch.setattr(service.joblib, "load", fake_joblib_load)

    with ThreadPoolExecutor(max_workers=8) as executor:
        models = list(executor.map(lambda _: service.load_model(), range(16)))

    assert len(load_calls) == 1
    assert all(model is loaded_model for model in models)
